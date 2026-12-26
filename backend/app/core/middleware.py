"""Protections that apply to every request, whichever feature serves it."""

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

MAX_BODY_BYTES = 64 * 1024  # the largest real request is a short chat message or a profile
MAX_AUDIO_BYTES = 1024 * 1024  # a recording of 20 seconds
AUDIO_PATH = "/api/voice"

_STRICT_CSP = "default-src 'none'; frame-ancestors 'none'"
_WEB_CSP = (
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)
_HEADERS = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
}


class BodyLimitMiddleware:
    """Refuses oversized requests before anything parses them, chunked ones included."""

    def __init__(self, app: ASGIApp, limit: int = MAX_BODY_BYTES):
        self.app = app
        self.limit = limit

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        limit = MAX_AUDIO_BYTES if scope["path"] == AUDIO_PATH else self.limit
        messages: list[Message] = []
        size = 0
        while True:
            message = await receive()
            messages.append(message)
            size += len(message.get("body", b""))
            if size > limit:
                response = JSONResponse(
                    {"error": {"code": "too_large", "message": "The request is too large"}}, status_code=413
                )
                return await response(scope, receive, send)
            if message["type"] != "http.request" or not message.get("more_body"):
                break

        async def replay() -> Message:
            return messages.pop(0) if messages else await receive()

        await self.app(scope, replay, send)


class SecurityHeadersMiddleware:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path = scope["path"]
        headers = dict(_HEADERS)
        if not path.startswith("/api/docs"):  # the docs page loads its scripts from a CDN
            headers["content-security-policy"] = _STRICT_CSP if path.startswith(("/api", "/mcp")) else _WEB_CSP

        async def with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                extra = [(k.encode(), v.encode()) for k, v in headers.items()]
                message = {**message, "headers": [*message.get("headers", []), *extra]}
            await send(message)

        await self.app(scope, receive, with_headers)
