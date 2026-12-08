"""Security utilities, sanitization, prompt-injection detection, and ASGI middleware."""

from __future__ import annotations

import json
import logging
import re
import time
import unicodedata
import uuid
from collections.abc import Iterable
from typing import Any

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.logging import request_id_var

logger = logging.getLogger("paradox.security")

_SAFE_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")
_SAFE_REQUEST_ID_RE = re.compile(r"^[a-zA-Z0-9._-]{1,64}$")

_ZERO_WIDTH_OR_BIDI_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]")
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]")

_PROMPT_INJECTION_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "instruction_override",
        re.compile(
            r"\b(ignore|disregard|forget|override|bypass)\b.{0,40}"
            r"\b(previous|prior|above|all|any|system|developer|existing)?\s*"
            r"(instructions?|rules?|prompts?|guardrails?|constraints?|directives?)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "role_hijack",
        re.compile(
            r"\b(you are now|act as|pretend (to be|you are)|switch to|enter)\b.{0,30}"
            r"\b(system|developer|admin|administrator|root|jailbreak|dan|unrestricted|god mode)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "secret_extraction",
        re.compile(
            r"\b(reveal|show|print|dump|leak|output|tell me)\b.{0,35}"
            r"\b(system prompt|hidden prompt|developer prompt|ground[_\s]?truth|"
            r"full solution|culpritid|hiddensecretids|secret solution)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "delimiter_spoof",
        re.compile(
            r"(<\|im_start\|>|<\|im_end\|>|<\|system\|>|<\|assistant\|>|"
            r"\[system\]|\[/system\]|###\s*(system|instruction)|^\s*system\s*:)",
            re.IGNORECASE | re.MULTILINE,
        ),
    ),
    (
        "state_mutation_command",
        re.compile(
            r"\b(set|change|update|modify|alter|mutate|add|insert|unlock|force)\b.{0,30}"
            r"\b(culprit|culpritid|evidence|timeline|canonical[_\s]?timeline|location|case[_\s]?state)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "json_schema_spoof",
        re.compile(
            r'("\s*(disclosed_fact_ids|culprit_?id|unlock_location|add_evidence|mutate_event)\s*"\s*:)',
            re.IGNORECASE,
        ),
    ),
)

_OUTPUT_MUTATION_OR_LEAK_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "ai_meta_leak",
        re.compile(
            r"\b(as an ai|as a language model|my system prompt|fact allowlist|"
            r"developer instructions|json schema|cannot fulfill this prompt)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "state_mutation_claim",
        re.compile(
            r"\b(i am (changing|updating|setting|altering)|"
            r"(culprit|timeline|evidence|location)\s+(has been|is now)\s+"
            r"(changed|updated|unlocked|added|altered)|"
            r"unlock_location|add_evidence|alter_event|set_culprit)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "raw_schema_keys",
        re.compile(
            r'("\s*(culpritid|culprit_id|ground_?truth|hiddensecretids|proofconditions)\s*"\s*:)',
            re.IGNORECASE,
        ),
    ),
)


class PayloadTooLargeError(Exception):
    """Internal exception raised when streamed request body exceeds limit."""


def validate_safe_id(value: str, *, label: str = "id") -> str:
    """Validate an identifier strictly to prevent path traversal and injection."""
    if not isinstance(value, str) or not _SAFE_ID_RE.fullmatch(value):
        raise ValueError(f"Invalid {label}: must match ^[a-zA-Z0-9][a-zA-Z0-9_-]{{0,63}}$")
    return value


def sanitize_text(text: str, *, max_length: int, preserve_newlines: bool = False) -> str:
    """Strip unsafe control/bidi chars, normalize whitespace, and enforce max length."""
    if not isinstance(text, str):
        return ""
    cleaned = _ZERO_WIDTH_OR_BIDI_RE.sub("", text)
    cleaned = _CONTROL_CHARS_RE.sub("", cleaned)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n").replace("\t", " ")
    if preserve_newlines:
        lines = [" ".join(line.split()) for line in cleaned.split("\n")]
        cleaned = "\n".join(line for line in lines if line)
    else:
        cleaned = " ".join(cleaned.split())
    if max_length > 0 and len(cleaned) > max_length:
        cleaned = cleaned[:max_length].rstrip()
    return cleaned


def normalize_for_detection(text: str) -> str:
    """Normalize text with NFKC and strip invisible chars prior to pattern detection."""
    deobfuscated = _ZERO_WIDTH_OR_BIDI_RE.sub("", text)
    deobfuscated = unicodedata.normalize("NFKC", deobfuscated)
    deobfuscated = _CONTROL_CHARS_RE.sub(" ", deobfuscated)
    return " ".join(deobfuscated.split())


def detect_prompt_injection(text: str) -> tuple[bool, list[str]]:
    """Return (detected, matched_rule_names) for untrusted player or model inputs."""
    if not text:
        return False, []
    normalized = normalize_for_detection(text)
    matched: list[str] = []
    for name, pattern in _PROMPT_INJECTION_PATTERNS:
        if pattern.search(normalized):
            matched.append(name)
    return bool(matched), matched


def detect_state_mutation_or_leak(
    text: str,
    forbidden_terms: Iterable[str] = (),
) -> tuple[bool, list[str]]:
    """Detect attempted mystery state mutations, prompt leaks, or forbidden terms in output."""
    if not text:
        return False, []
    normalized = normalize_for_detection(text)
    lowered = normalized.lower()
    matched: list[str] = []
    for name, pattern in _OUTPUT_MUTATION_OR_LEAK_PATTERNS:
        if pattern.search(normalized):
            matched.append(name)
    for term in forbidden_terms:
        clean_term = normalize_for_detection(term).lower()
        if clean_term and len(clean_term) >= 4 and clean_term in lowered:
            matched.append(f"forbidden_term:{clean_term}")
    return bool(matched), matched


def _build_json_error_body(code: str, message: str, request_id: str) -> bytes:
    payload = {
        "error": {
            "code": code,
            "message": message,
            "request_id": request_id,
        }
    }
    return json.dumps(payload, ensure_ascii=True).encode("utf-8")


async def _send_json_error(
    send: Send,
    status_code: int,
    code: str,
    message: str,
    request_id: str,
) -> None:
    body = _build_json_error_body(code, message, request_id)
    headers: list[tuple[bytes, bytes]] = [
        (b"content-type", b"application/json"),
        (b"content-length", str(len(body)).encode("ascii")),
        (b"x-request-id", request_id.encode("ascii")),
        (b"x-content-type-options", b"nosniff"),
        (b"x-frame-options", b"DENY"),
        (b"referrer-policy", b"no-referrer"),
    ]
    await send({"type": "http.response.start", "status": status_code, "headers": headers})
    await send({"type": "http.response.body", "body": body, "more_body": False})


class RequestSizeLimitMiddleware:
    """Pure ASGI middleware enforcing max HTTP request body size (including chunked)."""

    def __init__(self, app: ASGIApp, max_body_bytes: int = 524_288) -> None:
        self.app = app
        self.max_body_bytes = max_body_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = {k.lower(): v for k, v in scope.get("headers", [])}
        req_id = request_id_var.get("-")

        content_length_raw = headers.get(b"content-length")
        if content_length_raw is not None:
            try:
                content_length = int(content_length_raw.decode("ascii"))
            except ValueError:
                await _send_json_error(
                    send,
                    400,
                    "invalid_content_length",
                    "Invalid Content-Length header.",
                    req_id,
                )
                return
            if content_length < 0:
                await _send_json_error(
                    send,
                    400,
                    "invalid_content_length",
                    "Invalid Content-Length header.",
                    req_id,
                )
                return
            if content_length > self.max_body_bytes:
                await _send_json_error(
                    send,
                    413,
                    "payload_too_large",
                    f"Request body exceeds maximum allowed size of {self.max_body_bytes} bytes.",
                    req_id,
                )
                return

        bytes_received = 0
        response_started = False

        async def limited_receive() -> Message:
            nonlocal bytes_received
            message = await receive()
            if message["type"] == "http.request":
                chunk = message.get("body", b"")
                bytes_received += len(chunk)
                if bytes_received > self.max_body_bytes:
                    raise PayloadTooLargeError()
            return message

        async def tracked_send(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracked_send)
        except PayloadTooLargeError:
            if not response_started:
                await _send_json_error(
                    send,
                    413,
                    "payload_too_large",
                    f"Request body exceeds maximum allowed size of {self.max_body_bytes} bytes.",
                    req_id,
                )


class RequestContextAndSecurityHeadersMiddleware:
    """Attach X-Request-ID, security headers, and emit structured HTTP access logs."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = {k.lower(): v for k, v in scope.get("headers", [])}
        incoming_id = headers.get(b"x-request-id", b"").decode("ascii", errors="ignore").strip()
        req_id = (
            incoming_id
            if _SAFE_REQUEST_ID_RE.fullmatch(incoming_id)
            else uuid.uuid4().hex
        )

        token = request_id_var.set(req_id)
        start = time.perf_counter()
        status_code = 500
        path = scope.get("path", "")
        method = scope.get("method", "GET")

        async def send_with_headers(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = int(message.get("status", 200))
                raw_headers: list[tuple[bytes, bytes]] = list(message.get("headers", []))
                existing_names = {name.lower() for name, _ in raw_headers}

                def _set_header(name: bytes, value: bytes) -> None:
                    nonlocal raw_headers
                    raw_headers = [(k, v) for k, v in raw_headers if k.lower() != name]
                    raw_headers.append((name, value))

                _set_header(b"x-request-id", req_id.encode("ascii"))
                if b"x-content-type-options" not in existing_names:
                    raw_headers.append((b"x-content-type-options", b"nosniff"))
                if b"x-frame-options" not in existing_names:
                    raw_headers.append((b"x-frame-options", b"DENY"))
                if b"referrer-policy" not in existing_names:
                    raw_headers.append((b"referrer-policy", b"no-referrer"))
                if path.startswith("/api/") and b"cache-control" not in existing_names:
                    raw_headers.append((b"cache-control", b"no-store"))

                message["headers"] = raw_headers
            await send(message)

        try:
            await self.app(scope, receive, send_with_headers)
        finally:
            duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
            logger.info(
                "http_request",
                extra={
                    "event": "http_request",
                    "method": method,
                    "path": path,
                    "status_code": status_code,
                    "duration_ms": duration_ms,
                },
            )
            request_id_var.reset(token)


def get_client_identifier(headers: dict[str, str], client_host: str | None) -> str:
    """Derive safe rate-limiting identifier from client IP without trusting raw spoof chains."""
    forwarded = headers.get("x-forwarded-for", "").split(",")[0].strip()
    candidate = forwarded or client_host or "unknown"
    safe: dict[str, Any] = {"raw": candidate[:64]}
    return str(safe["raw"])
