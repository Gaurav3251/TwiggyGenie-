from starlette.requests import Request

from app.core.config import get_settings


def client_ip(request: Request) -> str:
    """Forwarded headers are trusted only behind Vercel's proxy; anywhere else a client could invent them."""
    if get_settings().vercel:
        forwarded = request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[0].strip()[:64]
    return request.client.host if request.client else "unknown"
