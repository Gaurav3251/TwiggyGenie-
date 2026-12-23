"""Application factory. Run locally with: uvicorn app.main:app --reload"""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

from app.agent.router import router as chat_router
from app.core.config import ROOT
from app.core.errors import AppError
from app.core.logging import configure_logging
from app.features.auth.router import router as auth_router
from app.features.cart.router import router as cart_router
from app.features.catalog.router import router as catalog_router
from app.features.orders.router import router as orders_router
from app.features.users.router import router as users_router
from app.mcp_server.auth import McpAuthMiddleware
from app.mcp_server.server import build_mcp, mcp_asgi_app


class SpaFiles(StaticFiles):
    """Serves the built React app, falling back to index.html for client-side routes."""

    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as err:
            if err.status_code == 404 and not path.startswith(("api", "mcp")):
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
            yield

    app = FastAPI(
        title="Twiggy Genie",
        version="1.0.0",
        lifespan=lifespan,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
    )
    app.add_middleware(McpAuthMiddleware)

    api = APIRouter(prefix="/api")

    @api.get("/health")
    def health() -> dict:
        return {"ok": True}

    for router in (auth_router, users_router, catalog_router, cart_router, orders_router, chat_router):
        api.include_router(router)
    app.include_router(api)
    app.router.routes.extend(mcp_app.routes)  # adds /mcp

    @app.exception_handler(AppError)
    def app_error(_: Request, err: AppError):
        return JSONResponse(err.body(), status_code=err.status)

    @app.exception_handler(RequestValidationError)
    def invalid(_: Request, err: RequestValidationError):
        details = "; ".join(f"{'.'.join(str(p) for p in e['loc'][1:])}: {e['msg']}" for e in err.errors())
        return _error(400, "invalid_input", details)

    @app.exception_handler(HTTPException)
    def http_error(_: Request, err: HTTPException):
        return _error(err.status_code, "not_found" if err.status_code == 404 else "http_error", str(err.detail))

    dist = ROOT / "frontend" / "dist"
    if dist.is_dir():
        app.mount("/", SpaFiles(directory=dist, html=True), name="web")
    return app


app = create_app()
