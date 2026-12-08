"""Resilience primitives: CircuitBreaker, SlidingWindowRateLimiter, and TTLLRUCache."""

from __future__ import annotations

import threading
import time
from collections import OrderedDict, deque
from collections.abc import Callable
from dataclasses import dataclass
from enum import StrEnum


class CircuitState(StrEnum):
    """States for the external AI provider circuit breaker."""

    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"


@dataclass(frozen=True)
class CircuitSnapshot:
    """Observable circuit breaker state for diagnostics and capability reporting."""

    state: CircuitState
    consecutive_failures: int
    cooldown_remaining_seconds: float


class CircuitBreaker:
    """Thread-safe circuit breaker protecting upstream Groq calls."""

    def __init__(
        self,
        *,
        failure_threshold: int = 3,
        cooldown_seconds: float = 60.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if failure_threshold < 1:
            raise ValueError("failure_threshold must be >= 1")
        if cooldown_seconds <= 0:
            raise ValueError("cooldown_seconds must be > 0")
        self._failure_threshold = failure_threshold
        self._cooldown_seconds = cooldown_seconds
        self._clock = clock
        self._lock = threading.Lock()
        self._state = CircuitState.CLOSED
        self._consecutive_failures = 0
        self._opened_at: float | None = None
        self._half_open_probe_in_flight = False

    def allow_request(self) -> bool:
        """Return True if an upstream attempt is allowed under current circuit state."""
        with self._lock:
            now = self._clock()
            if self._state == CircuitState.CLOSED:
                return True
            if self._state == CircuitState.OPEN:
                assert self._opened_at is not None
                if (now - self._opened_at) >= self._cooldown_seconds:
                    self._state = CircuitState.HALF_OPEN
                    self._half_open_probe_in_flight = True
                    return True
                return False
            # HALF_OPEN: allow only one probe at a time.
            if not self._half_open_probe_in_flight:
                self._half_open_probe_in_flight = True
                return True
            return False

    def record_success(self) -> None:
        """Close the circuit and reset consecutive failure count after a healthy call."""
        with self._lock:
            self._state = CircuitState.CLOSED
            self._consecutive_failures = 0
            self._opened_at = None
            self._half_open_probe_in_flight = False

    def record_failure(self) -> None:
        """Record an upstream error and trip OPEN when threshold is reached or probe fails."""
        with self._lock:
            now = self._clock()
            if self._state == CircuitState.HALF_OPEN:
                self._state = CircuitState.OPEN
                self._opened_at = now
                self._half_open_probe_in_flight = False
                self._consecutive_failures = max(
                    self._consecutive_failures + 1, self._failure_threshold
                )
                return

            self._consecutive_failures += 1
            if self._consecutive_failures >= self._failure_threshold:
                self._state = CircuitState.OPEN
                self._opened_at = now
                self._half_open_probe_in_flight = False

    def snapshot(self) -> CircuitSnapshot:
        """Return current circuit state without mutating transitions."""
        with self._lock:
            now = self._clock()
            remaining = 0.0
            state = self._state
            if state == CircuitState.OPEN and self._opened_at is not None:
                elapsed = now - self._opened_at
                if elapsed >= self._cooldown_seconds:
                    remaining = 0.0
                else:
                    remaining = round(self._cooldown_seconds - elapsed, 3)
            return CircuitSnapshot(
                state=state,
                consecutive_failures=self._consecutive_failures,
                cooldown_remaining_seconds=remaining,
            )


@dataclass(frozen=True)
class RateLimitResult:
    """Outcome of checking a rate-limit bucket."""

    allowed: bool
    remaining: int
    retry_after_seconds: float


class SlidingWindowRateLimiter:
    """In-memory sliding-window rate limiter keyed by client/session identifier."""

    def __init__(
        self,
        *,
        max_requests: int = 60,
        window_seconds: float = 60.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if max_requests < 1:
            raise ValueError("max_requests must be >= 1")
        if window_seconds <= 0:
            raise ValueError("window_seconds must be > 0")
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._clock = clock
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def check(self, key: str) -> RateLimitResult:
        """Consume one request slot for `key` if within the sliding window budget."""
        now = self._clock()
        cutoff = now - self._window_seconds
        with self._lock:
            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self._max_requests:
                oldest = bucket[0]
                retry_after = max(0.0, round(self._window_seconds - (now - oldest), 3))
                return RateLimitResult(allowed=False, remaining=0, retry_after_seconds=retry_after)

            bucket.append(now)
            remaining = max(0, self._max_requests - len(bucket))
            return RateLimitResult(allowed=True, remaining=remaining, retry_after_seconds=0.0)


class TTLLRUCache[V]:
    """Thread-safe bounded LRU cache with per-entry TTL expiration."""

    def __init__(
        self,
        *,
        max_entries: int = 256,
        ttl_seconds: float = 300.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if max_entries < 1:
            raise ValueError("max_entries must be >= 1")
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds must be > 0")
        self._max_entries = max_entries
        self._ttl_seconds = ttl_seconds
        self._clock = clock
        self._lock = threading.Lock()
        self._store: OrderedDict[str, tuple[float, V]] = OrderedDict()

    def get(self, key: str) -> V | None:
        """Retrieve a live cached item or return None if missing/expired."""
        now = self._clock()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if now >= expires_at:
                del self._store[key]
                return None
            self._store.move_to_end(key)
            return value

    def set(self, key: str, value: V) -> None:
        """Store `value` under `key`, evicting oldest entry if capacity is exceeded."""
        expires_at = self._clock() + self._ttl_seconds
        with self._lock:
            if key in self._store:
                self._store.move_to_end(key)
            self._store[key] = (expires_at, value)
            while len(self._store) > self._max_entries:
                self._store.popitem(last=False)

    def clear(self) -> None:
        """Remove all cached entries."""
        with self._lock:
            self._store.clear()
