"""Facts about the incoming request that several parts of the backend need."""
from fastapi import Request


def client_ip(request: Request) -> str:
    """
    The visitor's IP address.

    Vercel sets X-Forwarded-For itself and drops any value the client sent,
    so its first entry is the real client IP there. Locally there is no
    proxy and the socket address is used.
    """
    ip_address = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if not ip_address:
        ip_address = request.client.host if request.client else "unknown"
    return ip_address
