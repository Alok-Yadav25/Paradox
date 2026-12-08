"""SQLite repositories for quota enforcement and response caching."""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.database.models import QuotaCounter, ResponseCacheEntry

logger = logging.getLogger("paradox.database")


@dataclass(frozen=True)
class QuotaStatus:
    """Snapshot of global daily and optional session AI quotas."""

    global_daily_limit: int
    global_daily_used: int
    global_daily_remaining: int
    session_limit: int
    session_used: int | None
    session_remaining: int | None
    quota_enforced: bool


class QuotaRepository:
    """Enforces global daily and per-session AI quotas backed by SQLite."""

    def __init__(
        self,
        session_factory: sessionmaker[Session],
        *,
        global_daily_limit: int,
        session_limit: int,
    ) -> None:
        self._session_factory = session_factory
        self._global_daily_limit = global_daily_limit
        self._session_limit = session_limit

    @staticmethod
    def _global_key(now: datetime) -> str:
        return f"global:{now.strftime('%Y-%m-%d')}"

    @staticmethod
    def _session_key(session_id: str) -> str:
        return f"session:{session_id}"

    def _ensure_counter(
        self,
        db: Session,
        scope_type: str,
        scope_key: str,
        limit_count: int,
    ) -> QuotaCounter:
        stmt = select(QuotaCounter).where(
            QuotaCounter.scope_type == scope_type,
            QuotaCounter.scope_key == scope_key,
        )
        counter = db.execute(stmt).scalar_one_or_none()
        if counter is None:
            counter = QuotaCounter(
                scope_type=scope_type,
                scope_key=scope_key,
                used_count=0,
                limit_count=limit_count,
            )
            db.add(counter)
            db.flush()
        return counter

    def get_status(self, session_id: str | None = None) -> QuotaStatus:
        """Read current quota usage; reports quota_enforced=False if SQLite fails."""
        now = datetime.now(UTC)
        g_key = self._global_key(now)
        try:
            with self._session_factory() as db:
                g_counter = db.execute(
                    select(QuotaCounter).where(
                        QuotaCounter.scope_type == "global_daily",
                        QuotaCounter.scope_key == g_key,
                    )
                ).scalar_one_or_none()
                g_used = g_counter.used_count if g_counter else 0

                s_used: int | None = None
                s_rem: int | None = None
                if session_id:
                    s_counter = db.execute(
                        select(QuotaCounter).where(
                            QuotaCounter.scope_type == "session_total",
                            QuotaCounter.scope_key == self._session_key(session_id),
                        )
                    ).scalar_one_or_none()
                    s_used = s_counter.used_count if s_counter else 0
                    s_rem = max(0, self._session_limit - s_used)

                return QuotaStatus(
                    global_daily_limit=self._global_daily_limit,
                    global_daily_used=g_used,
                    global_daily_remaining=max(0, self._global_daily_limit - g_used),
                    session_limit=self._session_limit,
                    session_used=s_used,
                    session_remaining=s_rem,
                    quota_enforced=True,
                )
        except SQLAlchemyError as exc:
            logger.warning("quota_status_unavailable: %s", type(exc).__name__)
            return QuotaStatus(
                global_daily_limit=self._global_daily_limit,
                global_daily_used=self._global_daily_limit,
                global_daily_remaining=0,
                session_limit=self._session_limit,
                session_used=None,
                session_remaining=0 if session_id else None,
                quota_enforced=False,
            )

    def try_consume_ai_quota(self, session_id: str) -> tuple[bool, str | None]:
        """Atomically reserve 1 global + 1 session quota unit. Fails closed on DB error."""
        now = datetime.now(UTC)
        g_key = self._global_key(now)
        s_key = self._session_key(session_id)
        try:
            with self._session_factory() as db:
                with db.begin():
                    self._ensure_counter(db, "global_daily", g_key, self._global_daily_limit)
                    self._ensure_counter(db, "session_total", s_key, self._session_limit)

                    g_res = db.execute(
                        update(QuotaCounter)
                        .where(
                            QuotaCounter.scope_type == "global_daily",
                            QuotaCounter.scope_key == g_key,
                            QuotaCounter.used_count < self._global_daily_limit,
                        )
                        .values(used_count=QuotaCounter.used_count + 1, updated_at=now)
                    )
                    if g_res.rowcount != 1:
                        db.rollback()
                        return False, "global_quota_exhausted"

                    s_res = db.execute(
                        update(QuotaCounter)
                        .where(
                            QuotaCounter.scope_type == "session_total",
                            QuotaCounter.scope_key == s_key,
                            QuotaCounter.used_count < self._session_limit,
                        )
                        .values(used_count=QuotaCounter.used_count + 1, updated_at=now)
                    )
                    if s_res.rowcount != 1:
                        db.rollback()
                        return False, "session_quota_exhausted"

                return True, None
        except SQLAlchemyError as exc:
            logger.warning("quota_consume_failed_closed: %s", type(exc).__name__)
            return False, "quota_store_unavailable"


class ResponseCacheRepository:
    """Persistent SQLite cache for validated AI dialogue and narrative responses."""

    def __init__(self, session_factory: sessionmaker[Session], *, ttl_seconds: int = 300) -> None:
        self._session_factory = session_factory
        self._ttl_seconds = ttl_seconds

    def get(self, cache_key: str, *, kind: str) -> dict[str, Any] | None:
        """Fetch an unexpired cached response payload from SQLite."""
        now = datetime.now(UTC)
        try:
            with self._session_factory() as db:
                row = db.execute(
                    select(ResponseCacheEntry).where(
                        ResponseCacheEntry.cache_key == cache_key,
                        ResponseCacheEntry.kind == kind,
                    )
                ).scalar_one_or_none()
                if row is None:
                    return None
                expires_at = row.expires_at
                if expires_at.tzinfo is None:
                    expires_at = expires_at.replace(tzinfo=UTC)
                if now >= expires_at:
                    db.delete(row)
                    db.commit()
                    return None
                row.hit_count += 1
                db.commit()
                parsed = json.loads(row.payload_json)
                return parsed if isinstance(parsed, dict) else None
        except (SQLAlchemyError, json.JSONDecodeError):
            return None

    def set(self, cache_key: str, *, kind: str, payload: dict[str, Any]) -> None:
        """Persist a validated response payload with TTL."""
        now = datetime.now(UTC)
        expires_at = now + timedelta(seconds=self._ttl_seconds)
        serialized = json.dumps(payload, ensure_ascii=True)
        try:
            with self._session_factory() as db:
                row = db.execute(
                    select(ResponseCacheEntry).where(ResponseCacheEntry.cache_key == cache_key)
                ).scalar_one_or_none()
                if row is None:
                    db.add(
                        ResponseCacheEntry(
                            cache_key=cache_key,
                            kind=kind,
                            payload_json=serialized,
                            created_at=now,
                            expires_at=expires_at,
                            hit_count=0,
                        )
                    )
                else:
                    row.kind = kind
                    row.payload_json = serialized
                    row.created_at = now
                    row.expires_at = expires_at
                db.commit()
        except SQLAlchemyError:
            logger.debug("response_cache_write_skipped", exc_info=True)
