"""Every /mcp request needs a user's bearer token."""

from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.database import session_scope
from app.core.security import bearer_token
from app.features.auth.service import user_for_token
from app.features.users.schemas import UserView


def _lookup(token: str) -> UserView | None:
    with session_scope() as db:
        return user_for_token(db, token)


class McpAuthMiddleware:
    def __init__(self, app: ASGIApp, path: str = "/mcp"):
        self.app = app
        self.path = path

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["path"].rstrip("/") != self.path:
            return await self.app(scope, receive, send)
        header = dict(scope["headers"]).get(b"authorization", b"").decode("latin-1")
        token = bearer_token(header)
        user = await run_in_threadpool(_lookup, token) if token else None
        if not user:
            response = JSONResponse(
                {"error": "Send a valid token: Authorization: Bearer <token>"},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            return await response(scope, receive, send)
        scope.setdefault("state", {})["user"] = user
        await self.app(scope, receive, send)
