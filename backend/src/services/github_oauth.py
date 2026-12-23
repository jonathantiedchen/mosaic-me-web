"""GitHub OAuth web flow, used only to find out who is logging in.

The GitHub App is shared with another site and its tokens can write to that
site's repository. So the token is used once, to read the user's id, then
revoked at GitHub. It is never stored, logged or sent to the browser.
"""
import base64
import json
import logging
import urllib.parse
import urllib.request
from typing import Optional

from starlette.concurrency import run_in_threadpool

from ..config import config

logger = logging.getLogger(__name__)

AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
TOKEN_URL = "https://github.com/login/oauth/access_token"
USER_URL = "https://api.github.com/user"
REVOKE_URL = "https://api.github.com/applications/{client_id}/token"


def is_enabled() -> bool:
    return bool(config.GITHUB_CLIENT_ID and config.GITHUB_CLIENT_SECRET)


def authorize_url(state: str) -> str:
    """Where to send the browser; GitHub returns it to our callback URL, which the app must list."""
    return AUTHORIZE_URL + "?" + urllib.parse.urlencode({
        "client_id": config.GITHUB_CLIENT_ID,
        "redirect_uri": config.GITHUB_CALLBACK_URL,
        "state": state,
        "allow_signup": "false",
    })


def _revoke(token: str) -> None:
    """Revoke this one token; the other site's logins are not affected."""
    credentials = f"{config.GITHUB_CLIENT_ID}:{config.GITHUB_CLIENT_SECRET}".encode()
    request = urllib.request.Request(
        REVOKE_URL.format(client_id=urllib.parse.quote(config.GITHUB_CLIENT_ID, safe="")),
        data=json.dumps({"access_token": token}).encode(),
        method="DELETE",
        headers={
            "Authorization": f"Basic {base64.b64encode(credentials).decode()}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "mosaic-me",
        },
    )
    try:
        urllib.request.urlopen(request, timeout=5).close()
    except Exception as e:
        # The login itself is fine, and the token is dropped either way
        logger.error(f"Could not revoke the GitHub login token: {e}")


def _fetch_user_id(code: str) -> Optional[int]:
    body = urllib.parse.urlencode({
        "client_id": config.GITHUB_CLIENT_ID,
        "client_secret": config.GITHUB_CLIENT_SECRET,
        "code": code,
        "redirect_uri": config.GITHUB_CALLBACK_URL,
    }).encode()
    request = urllib.request.Request(TOKEN_URL, data=body, headers={"Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=10) as response:
        reply = json.load(response)
    # GitHub reports a bad or used code with status 200 and an "error" field
    token = reply.get("access_token")
    if not token:
        logger.warning(f"GitHub refused the login code: {reply.get('error')}")
        return None

    request = urllib.request.Request(USER_URL, headers={
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "User-Agent": "mosaic-me",
    })
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            user_id = json.load(response).get("id")
    finally:
        _revoke(token)
    return user_id if isinstance(user_id, int) else None


async def fetch_user_id(code: str) -> Optional[int]:
    """The numeric GitHub id of whoever approved this one-time code, or None."""
    try:
        return await run_in_threadpool(_fetch_user_id, code)
    except Exception as e:
        logger.error(f"GitHub login failed: {e}")
        return None
