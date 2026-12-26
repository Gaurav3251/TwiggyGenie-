"""Application factory. Run locally with: uvicorn app.main:app --reload"""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from psycopg.errors import UndefinedColumn, UndefinedTable
from sqlalchemy.exc import DataError, ProgrammingError
from starlette.exceptions import HTTPException

from app.agent.router import router as chat_router
from app.agent.router import warm_up
from app.core.config import ROOT, get_settings
from app.core.errors import AppError
from app.core.logging import configure_logging
from app.core.middleware import BodyLimitMiddleware, SecurityHeadersMiddleware
from app.features.auth.router import router as auth_router
from app.features.cart.router import router as cart_router
from app.features.catalog.router import router as catalog_router
from app.features.groups.router import router as groups_router
from app.features.orders.router import router as orders_router
from app.features.suggestions.router import router as suggestions_router
from app.features.users.router import router as users_router
from app.features.voice.router import router as voice_router
from app.mcp_server.auth import McpAuthMiddleware
from app.mcp_server.server import build_mcp, mcp_asgi_app

log = logging.getLogger(__name__)


class SpaFiles(StaticFiles):
    """Serves the built React app, falling back to index.html for client-side routes."""

    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as err:
            # MCP clients probe /.well-known after a 401 and expect a 404 there, not a web page.
            if err.status_code == 404 and not path.startswith(("api", "mcp", ".well-known")):
                return FileResponse(Path(str(self.directory)) / "index.html")
            raise


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


def create_app() -> FastAPI:
    configure_logging()
    mcp = build_mcp()
    mcp_app = mcp_asgi_app(mcp)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        async with mcp.session_manager.run():
            warm_up()
            yield

    docs = get_settings().api_docs and not get_settings().vercel
    app = FastAPI(
        title="Twiggy Genie",
        version="1.0.0",
        lifespan=lifespan,
        docs_url="/api/docs" if docs else None,
        openapi_url="/api/openapi.json" if docs else None,
        redoc_url=None,
    )
    # The last one added runs first.
    app.add_middleware(McpAuthMiddleware)
    app.add_middleware(BodyLimitMiddleware)
    app.add_middleware(SecurityHeadersMiddleware)

    api = APIRouter(prefix="/api")

    @api.get("/health")
    def health() -> dict:
        return {"ok": True}

    for router in (
        auth_router,
        users_router,
        catalog_router,
        cart_router,
        orders_router,
        groups_router,
        suggestions_router,
        voice_router,
        chat_router,
    ):
        api.include_router(router)
    app.include_router(api)
    app.router.routes.extend(mcp_app.routes)  # adds /mcp

    @app.exception_handler(AppError)
    def app_error(_: Request, err: AppError):
        return JSONResponse(err.body(), status_code=err.status)

    @app.exception_handler(RequestValidationError)
    def invalid(_: Request, err: RequestValidationError):
        def explain(e: dict) -> str:
            if own := e.get("ctx", {}).get("error"):  # our own message, already a full sentence
                return str(own)
            field = ".".join(str(p) for p in e["loc"][1:])
            return f"{field}: {e['msg']}" if field else e["msg"]

        details = "; ".join(explain(e) for e in err.errors())
        return _error(400, "invalid_input", details)

    @app.exception_handler(DataError)
    def bad_data(_: Request, err: DataError):  # for example a null character in a text field
        return _error(400, "invalid_input", "That input contains characters that cannot be stored")

    @app.exception_handler(ProgrammingError)
    def bad_query(_: Request, err: ProgrammingError):
        if not isinstance(err.orig, (UndefinedTable, UndefinedColumn)):
            raise err
        log.error("The database is older than the code. Run: python -m scripts.setup_db (%s)", err.orig)
        return _error(503, "database_outdated", "This feature needs a database update. Run the database setup again.")

    @app.exception_handler(HTTPException)
    def http_error(_: Request, err: HTTPException):
        return _error(err.status_code, "not_found" if err.status_code == 404 else "http_error", str(err.detail))

    dist = ROOT / "frontend" / "dist"
    if dist.is_dir():
        app.mount("/", SpaFiles(directory=dist, html=True), name="web")
    return app


app = create_app()
