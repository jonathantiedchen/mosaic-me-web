"""Authentication API endpoints."""
from datetime import timedelta
from typing import Optional
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
import logging
import secrets
import uuid

from ..config import config
from ..db.database import get_db
from ..db.models import Admin, RefreshToken, utcnow
from ..services import github_oauth
from ..services.auth import AuthService

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()

# Initialize auth service
auth_service = AuthService(
    secret_key=config.JWT_SECRET_KEY,
    algorithm=config.JWT_ALGORITHM
)


# Pydantic models for request/response
class GithubLoginRequest(BaseModel):
    """What GitHub put in the callback URL."""
    code: str = Field(..., min_length=1, max_length=512)
    state: str = Field(..., min_length=1, max_length=512)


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

# Ties the callback to the browser that started the login, so nobody can log
# someone else's browser in with a code of their own
STATE_COOKIE = "github_login_state"
STATE_COOKIE_PATH = f"{config.API_V1_PREFIX}/auth/github"
STATE_TTL_SECONDS = 10 * 60


@router.get("/auth/github/start")
async def start_github_login(request: Request):
    """Send the browser to GitHub to log in."""
    if not github_oauth.is_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GitHub login is not configured"
        )

    state = secrets.token_urlsafe(32)
    response = RedirectResponse(
        github_oauth.authorize_url(state),
        status_code=status.HTTP_302_FOUND,
        headers={"Cache-Control": "no-store"},
    )
    response.set_cookie(
        STATE_COOKIE, state,
        max_age=STATE_TTL_SECONDS,
        path=STATE_COOKIE_PATH,
        httponly=True,
        samesite="lax",
        # Plain http is only for local development
        secure=request.url.hostname not in ("localhost", "127.0.0.1"),
    )
    return response


@router.post("/auth/github", response_model=TokenResponse)
async def github_login(
    body: GithubLoginRequest,
    response: Response,
    state_cookie: Optional[str] = Cookie(None, alias=STATE_COOKIE),
    db: AsyncSession = Depends(get_db),
):
    """
    Finish a GitHub login and return JWT tokens.

    Args:
        body: Code and state from the callback URL
        response: HTTP response (to clear the state cookie)
        state_cookie: State set by /auth/github/start in this browser
        db: Database session

    Returns:
        Access token and refresh token

    Raises:
        HTTPException: If the login is invalid or the GitHub account is not an admin
    """
    try:
        if not github_oauth.is_enabled():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="GitHub login is not configured"
            )

        if not state_cookie or not secrets.compare_digest(state_cookie.encode(), body.state.encode()):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="This login has expired. Please try again."
            )
        response.delete_cookie(STATE_COOKIE, path=STATE_COOKIE_PATH)

        github_id = await github_oauth.fetch_user_id(body.code)
        if github_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="GitHub could not confirm this login. Please try again."
            )

        result = await db.execute(
            select(Admin).where(Admin.github_id == github_id)
        )
        admin = result.scalar_one_or_none()

        if not admin or not admin.is_active:
            logger.warning(f"Login refused for GitHub account {github_id}: not an active admin")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This GitHub account has no admin access."
            )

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
