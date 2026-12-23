"""Refuse admin logins for a while after too many failed attempts."""
from datetime import datetime, timedelta
import hashlib
import hmac

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import config
from ..db.models import LoginAttempt, utcnow


def hash_ip(ip_address: str) -> str:
    """Keyed hash of the client IP, so the raw address is never stored."""
    return hmac.new(
        config.JWT_SECRET_KEY.encode(), f"login-ip:{ip_address}".encode(), hashlib.sha256
    ).hexdigest()


async def _seconds_until_allowed(
    db: AsyncSession, column, value: str, max_failures: int, window_minutes: int, now: datetime
) -> int:
    window = timedelta(minutes=window_minutes)
    result = await db.execute(
        select(func.count(), func.min(LoginAttempt.attempted_at)).where(
            column == value, LoginAttempt.attempted_at > now - window
        )
    )
    failures, oldest = result.one()
    if failures < max_failures:
        return 0
    # Blocked attempts are not recorded, so the count drops below the limit
    # as soon as the oldest failure leaves the window
    return max(1, int((oldest + window - now).total_seconds()) + 1)


async def seconds_until_allowed(db: AsyncSession, email: str, ip_hash: str) -> int:
    """0 if a login attempt may proceed, otherwise how long to wait."""
    now = utcnow()
    return max(
        await _seconds_until_allowed(
            db, LoginAttempt.ip_hash, ip_hash,
            config.LOGIN_IP_MAX_FAILURES, config.LOGIN_IP_WINDOW_MINUTES, now,
        ),
        await _seconds_until_allowed(
            db, LoginAttempt.email, email,
            config.LOGIN_EMAIL_MAX_FAILURES, config.LOGIN_EMAIL_WINDOW_MINUTES, now,
        ),
    )


async def record_failure(db: AsyncSession, email: str, ip_hash: str) -> None:
    """Count a failed attempt. Commits, because the caller then raises and rolls back."""
    db.add(LoginAttempt(email=email, ip_hash=ip_hash))
    await db.commit()


async def clear_failures(db: AsyncSession, email: str) -> None:
    """Forget an account's failed attempts after a successful login (caller commits)."""
    await db.execute(delete(LoginAttempt).where(LoginAttempt.email == email))
