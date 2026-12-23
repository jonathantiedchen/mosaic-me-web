"""Authentication API endpoints."""
from datetime import timedelta
from functools import lru_cache
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
import logging
import math
import secrets
import uuid

from ..config import config
from ..db.database import get_db
from ..db.models import Admin, RefreshToken, utcnow
from ..services import login_throttle
from ..services.auth import AuthService
from ..services.request_info import client_ip
from ..services.turnstile import require_turnstile

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()

# Initialize auth service
auth_service = AuthService(
    secret_key=config.JWT_SECRET_KEY,
    algorithm=config.JWT_ALGORITHM
)


# Pydantic models for request/response
class LoginRequest(BaseModel):
    """Login request model."""
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    """Token response model."""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    """Refresh token request model."""
    refresh_token: str


class AdminResponse(BaseModel):
    """Admin user response model."""
    id: str
    email: str
    full_name: Optional[str]
    is_active: bool


# Authentication endpoints

@lru_cache(maxsize=1)
def _dummy_password_hash() -> str:
    """A hash no password matches, checked when the email is unknown."""
    return auth_service.hash_password(secrets.token_urlsafe(32))


@router.post("/auth/login", response_model=TokenResponse)
async def login(
    request: Request,
    credentials: LoginRequest,
    db: AsyncSession = Depends(get_db),
    _bot_check: None = Depends(require_turnstile("login")),
):
    """
    Authenticate admin user and return JWT tokens.

    Args:
        request: HTTP request (for the client IP)
        credentials: Email and password
        db: Database session

    Returns:
        Access token and refresh token

    Raises:
        HTTPException: If authentication fails or there were too many failed attempts
    """
    try:
        email = credentials.email.lower()
        ip_hash = login_throttle.hash_ip(client_ip(request))

        wait_seconds = await login_throttle.seconds_until_allowed(db, email, ip_hash)
        if wait_seconds:
            logger.warning(f"Login throttled for {email}: too many failed attempts")
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed login attempts. Try again in {math.ceil(wait_seconds / 60)} minutes.",
                headers={"Retry-After": str(wait_seconds)},
            )

        # Find admin by email
        result = await db.execute(
            select(Admin).where(Admin.email == credentials.email)
        )
        admin = result.scalar_one_or_none()

        # Always run bcrypt, so the response time does not reveal whether the email exists
        password_ok = auth_service.verify_password(
            credentials.password,
            admin.password_hash if admin else _dummy_password_hash(),
        )

        if not admin or not admin.is_active or not password_ok:
            logger.warning(f"Failed login attempt for: {email}")
            await login_throttle.record_failure(db, email, ip_hash)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password"
            )

        await login_throttle.clear_failures(db, email)

        # Create tokens
        access_token = auth_service.create_access_token(
            data={"sub": str(admin.id), "email": admin.email},
            expires_delta=timedelta(minutes=config.ACCESS_TOKEN_EXPIRE_MINUTES)
        )

        refresh_token = auth_service.create_refresh_token(
            data={"sub": str(admin.id)},
            expires_delta=timedelta(days=config.REFRESH_TOKEN_EXPIRE_DAYS)
        )

        # Store hashed refresh token in database
        token_hash = auth_service.hash_refresh_token(refresh_token)
        db_refresh_token = RefreshToken(
            admin_id=admin.id,
            token_hash=token_hash,
            expires_at=utcnow() + timedelta(days=config.REFRESH_TOKEN_EXPIRE_DAYS)
        )
        db.add(db_refresh_token)

        # Update last login timestamp
        admin.last_login_at = utcnow()

        await db.commit()

        logger.info(f"Successful login for admin: {admin.email}")

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Login error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred during login"
        )


# A rotated-out refresh token seen again within this window is a benign race
# (two tabs refreshing at once); later than that it may have been stolen
REFRESH_REUSE_GRACE = timedelta(seconds=30)


async def _revoke_family_on_reuse(db: AsyncSession, token_hash: str, now) -> None:
    """Revoke all of an admin's refresh tokens when a revoked one is replayed."""
    result = await db.execute(
        select(RefreshToken.admin_id, RefreshToken.revoked_at).where(
            RefreshToken.token_hash == token_hash,
            RefreshToken.is_revoked == True
        )
    )
    reused = result.one_or_none()
    if not reused or not reused.revoked_at or now - reused.revoked_at <= REFRESH_REUSE_GRACE:
        return

    await db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.admin_id == reused.admin_id,
            RefreshToken.is_revoked == False
        )
        .values(is_revoked=True, revoked_at=now)
    )
    # Commit now: the 401 raised afterwards rolls back the request session
    await db.commit()
    logger.warning(f"Revoked all refresh tokens for admin {reused.admin_id}: rotated-out token reused")


@router.post("/auth/refresh", response_model=TokenResponse)
async def refresh_token(request: RefreshRequest, db: AsyncSession = Depends(get_db)):
    """
    Refresh access token using refresh token.

    Args:
        request: Refresh token request
        db: Database session

    Returns:
        New access token and refresh token

    Raises:
        HTTPException: If refresh token is invalid
    """
    try:
        # Verify refresh token
        payload = auth_service.verify_token(request.refresh_token, token_type="refresh")
        if not payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token"
            )

        admin_id = payload.get("sub")
        if not admin_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token payload"
            )

        try:
            admin_uuid = uuid.UUID(admin_id)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token payload"
            )

        # Claim the token atomically: of several requests presenting the same
        # token, only one can flip is_revoked, so only one gets new tokens
        token_hash = auth_service.hash_refresh_token(request.refresh_token)
        now = utcnow()
        claimed = await db.execute(
            update(RefreshToken)
            .where(
                RefreshToken.token_hash == token_hash,
                RefreshToken.admin_id == admin_uuid,
                RefreshToken.is_revoked == False,
                RefreshToken.expires_at > now
            )
            .values(is_revoked=True, revoked_at=now)
            .returning(RefreshToken.id)
        )

        if claimed.scalar_one_or_none() is None:
            await _revoke_family_on_reuse(db, token_hash, now)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token is invalid or expired"
            )

        # Get admin
        result = await db.execute(
            select(Admin).where(Admin.id == admin_uuid)
        )
        admin = result.scalar_one_or_none()

        if not admin or not admin.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Admin account is invalid or inactive"
            )

        # Create new tokens
        access_token = auth_service.create_access_token(
            data={"sub": str(admin.id), "email": admin.email},
            expires_delta=timedelta(minutes=config.ACCESS_TOKEN_EXPIRE_MINUTES)
        )

        new_refresh_token = auth_service.create_refresh_token(
            data={"sub": str(admin.id)},
            expires_delta=timedelta(days=config.REFRESH_TOKEN_EXPIRE_DAYS)
        )

        # Store new refresh token
        new_token_hash = auth_service.hash_refresh_token(new_refresh_token)
        new_db_refresh_token = RefreshToken(
            admin_id=admin.id,
            token_hash=new_token_hash,
            expires_at=utcnow() + timedelta(days=config.REFRESH_TOKEN_EXPIRE_DAYS)
        )
        db.add(new_db_refresh_token)

        await db.commit()

        logger.info(f"Token refreshed for admin: {admin.email}")

        return TokenResponse(
            access_token=access_token,
            refresh_token=new_refresh_token
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Token refresh error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred during token refresh"
        )


@router.post("/auth/logout")
async def logout(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db)
):
    """
    Logout admin by revoking all refresh tokens.

    Args:
        credentials: Bearer token credentials
        db: Database session

    Returns:
        Success message

    Raises:
        HTTPException: If logout fails
    """
    try:
        # Verify access token
        token = credentials.credentials
        payload = auth_service.verify_token(token, token_type="access")

        if not payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid access token"
            )

        admin_id = payload.get("sub")

        # Revoke all active refresh tokens for this admin
        await db.execute(
            update(RefreshToken)
            .where(
                RefreshToken.admin_id == admin_id,
                RefreshToken.is_revoked == False
            )
            .values(is_revoked=True, revoked_at=utcnow())
        )

        await db.commit()

        logger.info(f"Logout for admin: {admin_id}")

        return {"message": "Successfully logged out"}

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Logout error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred during logout"
        )


# Dependency for protected routes

async def get_current_admin(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db)
) -> Admin:
    """
    Dependency to get current authenticated admin from JWT token.

    Args:
        credentials: Bearer token credentials
        db: Database session

    Returns:
        Current admin user

    Raises:
        HTTPException: If authentication fails

    Usage:
        @app.get("/protected")
        async def protected_route(admin: Admin = Depends(get_current_admin)):
            return {"admin_email": admin.email}
    """
    try:
        # Verify access token
        token = credentials.credentials
        payload = auth_service.verify_token(token, token_type="access")

        if not payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not validate credentials",
                headers={"WWW-Authenticate": "Bearer"},
            )

        admin_id = payload.get("sub")
        if not admin_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not validate credentials",
                headers={"WWW-Authenticate": "Bearer"},
            )

        # Get admin from database
        result = await db.execute(
            select(Admin).where(Admin.id == admin_id)
        )
        admin = result.scalar_one_or_none()

        if not admin:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Admin not found",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if not admin.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin account is inactive"
            )

        return admin

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Authentication error: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


@router.get("/auth/me", response_model=AdminResponse)
async def get_current_admin_info(admin: Admin = Depends(get_current_admin)):
    """
    Get current authenticated admin information.

    Args:
        admin: Current admin (injected by dependency)

    Returns:
        Admin information
    """
    return AdminResponse(
        id=str(admin.id),
        email=admin.email,
        full_name=admin.full_name,
        is_active=admin.is_active
    )
