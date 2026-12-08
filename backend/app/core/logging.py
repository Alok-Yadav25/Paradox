"""Structured JSON logging with request correlation IDs and secret redaction."""

from __future__ import annotations

import json
import logging
import re
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")

_SECRET_PATTERNS = (
    re.compile(r"gsk_[A-Za-z0-9_-]{8,}"),
    re.compile(r"(Bearer\s+)[A-Za-z0-9._-]{8,}", re.IGNORECASE),
    re.compile(r"(api[_-]?key[\"']?\s*[:=]\s*[\"']?)[^\s\"',}]+", re.IGNORECASE),
)


def redact_secrets(text: str) -> str:
    """Mask potential API keys or bearer tokens from log strings."""
    masked = text
    masked = _SECRET_PATTERNS[0].sub("gsk_[REDACTED]", masked)
    masked = _SECRET_PATTERNS[1].sub(r"\1[REDACTED]", masked)
    masked = _SECRET_PATTERNS[2].sub(r"\1[REDACTED]", masked)
    return masked


class JsonFormatter(logging.Formatter):
    """Render log records as single-line structured JSON."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "request_id": request_id_var.get("-"),
            "message": redact_secrets(record.getMessage()),
        }
        for key in (
            "method",
            "path",
            "status_code",
            "duration_ms",
            "provider",
            "fallback_reason",
            "event",
        ):
            val = getattr(record, key, None)
            if val is not None:
                payload[key] = redact_secrets(val) if isinstance(val, str) else val

        if record.exc_info:
            payload["exception"] = redact_secrets(self.formatException(record.exc_info))

        return json.dumps(payload, ensure_ascii=True)


def configure_logging(level: str = "INFO") -> None:
    """Configure root logger with structured JSON formatting."""
    root = logging.getLogger()
    root.setLevel(level.upper())
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root.handlers = [handler]
