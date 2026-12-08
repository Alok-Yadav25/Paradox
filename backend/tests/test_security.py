"""Security middleware, CORS, request size limits, and secret redaction tests."""

from __future__ import annotations

import asyncio
import logging
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.logging import JsonFormatter
from app.core.security import RequestSizeLimitMiddleware
from tests.conftest import make_test_app


def test_request_body_size_limit_rejects_oversized_payload(tmp_path: Path) -> None:
    app, _ = make_test_app(tmp_path, max_request_body_bytes=1024)
    client = TestClient(app)

    oversized = {"caseData": {"padding": "x" * 2048}}
    resp = client.post("/api/v1/cases/validate", json=oversized)
    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "payload_too_large"
    assert "x-request-id" in resp.headers


def test_chunked_stream_exceeding_body_limit_rejected_without_content_length() -> None:
    async def dummy_app(_scope: object, receive: object, send: object) -> None:
        while True:
            msg = await receive()  # type: ignore[operator]
            if not msg.get("more_body", False):
                break
        await send({"type": "http.response.start", "status": 200, "headers": []})  # type: ignore[operator]
        await send({"type": "http.response.body", "body": b"ok", "more_body": False})  # type: ignore[operator]

    middleware = RequestSizeLimitMiddleware(dummy_app, max_body_bytes=64)
    chunks = [
        {"type": "http.request", "body": b"a" * 40, "more_body": True},
        {"type": "http.request", "body": b"b" * 40, "more_body": False},
    ]
    sent: list[dict[str, object]] = []

    async def fake_receive() -> dict[str, object]:
        return chunks.pop(0)

    async def fake_send(msg: dict[str, object]) -> None:
        sent.append(msg)

    asyncio.run(middleware({"type": "http", "headers": []}, fake_receive, fake_send))
    assert sent[0]["status"] == 413


def test_cors_allowed_origin_and_request_id_handling(tmp_path: Path) -> None:
    app, _ = make_test_app(tmp_path, allowed_origins=["http://localhost:5173"])
    client = TestClient(app)

    resp_ok = client.get(
        "/health",
        headers={"Origin": "http://localhost:5173", "X-Request-ID": "trace-abc-123"},
    )
    assert resp_ok.status_code == 200
    assert resp_ok.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert resp_ok.headers["x-request-id"] == "trace-abc-123"

    # Malicious CRLF/invalid X-Request-ID is replaced with a fresh UUID hex.
    resp_bad_id = client.get(
        "/health",
        headers={"Origin": "https://evil.example", "X-Request-ID": "bad id /..\\"},
    )
    assert resp_bad_id.status_code == 200
    assert "access-control-allow-origin" not in resp_bad_id.headers
    assert resp_bad_id.headers["x-request-id"] != "bad id /..\\"
    assert len(resp_bad_id.headers["x-request-id"]) == 32


def test_json_log_formatter_redacts_secrets() -> None:
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="paradox.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=10,
        msg="Upstream call failed with key gsk_1234567890abcdef and Bearer tokensecret123",
        args=(),
        exc_info=None,
    )
    rendered = formatter.format(record)
    assert "gsk_1234567890abcdef" not in rendered
    assert "tokensecret123" not in rendered
    assert "gsk_[REDACTED]" in rendered
    assert "Bearer [REDACTED]" in rendered
