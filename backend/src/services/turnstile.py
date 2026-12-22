"""Cloudflare Turnstile: check on the server that a request came from a person.

The browser solves a Turnstile challenge and sends the resulting one-time
token in the CF-Turnstile-Response header. Each protected endpoint redeems it
with Cloudflare's Siteverify API before doing any work.
"""
import json
import logging
import urllib.parse
import urllib.request
from typing import Optional

from fastapi import Header, HTTPException, status
from starlette.concurrency import run_in_threadpool

from ..config import config

logger = logging.getLogger(__name__)

SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
TOKEN_HEADER = "CF-Turnstile-Response"
MAX_TOKEN_LENGTH = 2048


def is_enabled() -> bool:
    return bool(config.TURNSTILE_SECRET_KEY)


def _siteverify(token: str) -> dict:
    body = urllib.parse.urlencode({
        "secret": config.TURNSTILE_SECRET_KEY,
        "response": token,
    }).encode()
    request = urllib.request.Request(
        SITEVERIFY_URL,
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.load(response)


async def verify_token(token: Optional[str], action: str) -> bool:
    """True only if Cloudflare confirms the token, for this action and one of our hostnames."""
    if not token or len(token) > MAX_TOKEN_LENGTH:
        return False
    if not config.TURNSTILE_HOSTNAMES:
        logger.error("Turnstile is on but TURNSTILE_HOSTNAMES is empty; rejecting all tokens")
        return False

    try:
        result = await run_in_threadpool(_siteverify, token)
    except Exception as e:
        # Network error, non-2xx or non-JSON reply: fail closed
        logger.error(f"Turnstile siteverify failed: {e}")
        return False

    if result.get("success") is not True:
        logger.info(f"Turnstile token rejected: {result.get('error-codes')}")
        return False
    # Cloudflare's public test keys (for local development) report no action
    testing_key = (result.get("metadata") or {}).get("result_with_testing_key") is True
    action_ok = result.get("action") == action or (testing_key and "action" not in result)
    if not action_ok or result.get("hostname") not in config.TURNSTILE_HOSTNAMES:
        logger.warning(
            f"Turnstile token for action {result.get('action')!r} on {result.get('hostname')!r} "
            f"used for action {action!r}"
        )
        return False
    return True


def require_turnstile(action: str):
    """Dependency that rejects the request unless it carries a valid token for this action."""
    async def check(token: Optional[str] = Header(None, alias=TOKEN_HEADER)) -> None:
        if not is_enabled():
            return
        if not await verify_token(token, action):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="The bot check failed. Please try again.",
            )
    return check
