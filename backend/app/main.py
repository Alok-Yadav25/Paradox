"""FastAPI application factory, security middleware, and top-level health route."""

from __future__ import annotations

import logging
import time
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.deps import build_container
from app.api.v1.router import router as v1_router
from app.core.config import Settings, get_settings
from app.core.logging import configure_logging, redact_secrets, request_id_var
from app.core.security import (
    RequestContextAndSecurityHeadersMiddleware,
    RequestSizeLimitMiddleware,
)
from app.schemas.common import ErrorDetail, ErrorResponse, HealthResponse

logger = logging.getLogger("paradox.main")


def create_app(
    settings: Settings | None = None,
    *,
    groq_client: Any | None = None,
) -> FastAPI:
    """Create and configure a PARADOX FastAPI application instance."""
    runtime_settings = settings or get_settings()
    configure_logging(runtime_settings.log_level)

    app = FastAPI(
        title=runtime_settings.app_name,
        version=runtime_settings.app_version,
        docs_url="/docs" if runtime_settings.debug else None,
        redoc_url="/redoc" if runtime_settings.debug else None,
        openapi_url="/openapi.json" if runtime_settings.debug else None,
    )

    container = build_container(runtime_settings, groq_client=groq_client)
    app.state.container = container

    # Middleware order (last added = outermost):
    # RequestContextAndSecurityHeaders -> CORSMiddleware -> RequestSizeLimit -> Router
    app.add_middleware(
        RequestSizeLimitMiddleware,
        max_body_bytes=runtime_settings.max_request_body_bytes,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=runtime_settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-Request-ID", "Accept"],
        expose_headers=["X-Request-ID", "Retry-After"],
    )
    app.add_middleware(RequestContextAndSecurityHeadersMiddleware)

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        req_id = request_id_var.get("-")
        message = redact_secrets(str(exc.detail)) if exc.detail else "Request failed."
        payload = ErrorResponse(
            error=ErrorDetail(
                code=f"http_{exc.status_code}",
                message=message,
                request_id=req_id,
            )
        )
        return JSONResponse(
            status_code=exc.status_code,
            content=payload.model_dump(exclude_none=True),
            headers=dict(exc.headers) if exc.headers else None,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        req_id = request_id_var.get("-")
        details: list[dict[str, str]] = []
        for err in exc.errors()[:10]:
            loc = ".".join(str(part) for part in err.get("loc", ()))
            details.append({"field": loc, "message": str(err.get("msg", "Invalid value"))})
        payload = ErrorResponse(
            error=ErrorDetail(
                code="validation_error",
                message="Request payload failed schema validation.",
                request_id=req_id,
                details=details,
            )
        )
        return JSONResponse(status_code=422, content=payload.model_dump(exclude_none=True))

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
        req_id = request_id_var.get("-")
        logger.exception("unhandled_server_error: %s", type(exc).__name__)
        payload = ErrorResponse(
            error=ErrorDetail(
                code="internal_error",
                message="An unexpected internal error occurred.",
                request_id=req_id,
            )
        )
        return JSONResponse(status_code=500, content=payload.model_dump(exclude_none=True))

    @app.get("/health", response_model=HealthResponse, tags=["system"])
    async def health(request: Request) -> HealthResponse:
        c = request.app.state.container
        uptime = max(0.0, round(time.monotonic() - c.started_at, 3))
        return HealthResponse(
            status="ok",
            service="paradox-backend",
            version=c.settings.app_version,
            uptime_seconds=uptime,
        )

    app.include_router(v1_router)
    return app


app = create_app()
