#!/usr/bin/env python3
"""Allow a GitHub account to log in as admin: creates the admin, or links an existing one."""
import asyncio
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

# Add parent directory to path to import from src
sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import select

from src.db.database import SessionLocal
from src.db.models import Admin


def github_user(username: str) -> dict:
    """Public profile of a GitHub user (needs no token)."""
    request = urllib.request.Request(
        f"https://api.github.com/users/{urllib.parse.quote(username, safe='')}",
        headers={"User-Agent": "mosaic-me"},
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.load(response)


async def link_admin(email: str, github_id: int) -> str:
    async with SessionLocal() as db:
        admin = (await db.execute(select(Admin).where(Admin.email == email))).scalar_one_or_none()
        action = "Linked existing" if admin else "Created"
        if admin is None:
            admin = Admin(email=email, is_active=True)
            db.add(admin)
        admin.github_id = github_id
        await db.commit()
        return action


def main():
    email = input("Admin email: ").strip()
    username = input("GitHub username: ").strip()
    if not email or not username:
        sys.exit("Both are required.")

    user = github_user(username)
    print(f"GitHub account: {user['login']} (id {user['id']}, {user['html_url']})")
    if input("Give this account admin access? [y/N] ").strip().lower() != "y":
        sys.exit("Cancelled.")

    action = asyncio.run(link_admin(email, user["id"]))
    print(f"{action} admin {email}.")


if __name__ == "__main__":
    main()
