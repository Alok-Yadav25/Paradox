"""Explicit, cached credential verification without generating content or exposing secrets."""

from __future__ import annotations

import asyncio
import time
from typing import Literal

import httpx
from pydantic import BaseModel

from app.core.config import Settings


class ConnectionCheck(BaseModel):
    status: Literal[
        "ready", "missing_key", "invalid_key", "model_unavailable", "rate_limited", "unavailable"
    ]
    model: str
    message: str


class ConnectionChecker:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._cached: ConnectionCheck | None = None
        self._checked_at = 0.0
        self._lock = asyncio.Lock()

    async def check(self) -> ConnectionCheck:
        async with self._lock:
            if self._cached and time.monotonic() - self._checked_at < 60:
                return self._cached
            model = self.settings.groq_model
            status = "unavailable"
            message = "The dialogue service could not be reached. Offline play is available."
            if not self.settings.has_groq_key:
                status, message = (
                    "missing_key",
                    "No server API key is configured. Offline play is available.",
                )
            else:
                try:
                    async with httpx.AsyncClient(timeout=8) as client:
                        response = await client.get(
                            "https://api.groq.com/openai/v1/models",
                            headers={
                                "Authorization": "Bearer "
                                + self.settings.groq_api_key.get_secret_value()
                            },
                        )
                    if response.status_code == 200:
                        models = response.json().get("data", [])
                        if any(
                            m.get("id") == model and m.get("active", True)
                            for m in models
                            if isinstance(m, dict)
                        ):
                            status, message = (
                                "ready",
                                "API key verified and the selected model is available. "
                                "No dialogue tokens were used by this check.",
                            )
                        else:
                            status, message = (
                                "model_unavailable",
                                "The key is valid, but the configured model is unavailable. "
                                "Update GROQ_MODEL on the server.",
                            )
                    elif response.status_code in (401, 403):
                        status, message = (
                            "invalid_key",
                            "The provider rejected the API key or its permissions. "
                            "Replace the server key and restart the backend.",
                        )
                    elif response.status_code == 429:
                        status, message = (
                            "rate_limited",
                            "The provider is rate limited. Wait before checking again; "
                            "offline play remains available.",
                        )
                except (httpx.HTTPError, ValueError, TypeError, AttributeError):
                    pass
            self._cached = ConnectionCheck(status=status, model=model, message=message)
            self._checked_at = time.monotonic()
            return self._cached
