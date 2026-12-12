"""TTL cache with stale-record fallback so API outages never fabricate data."""

import time
from typing import Any, Dict, Optional, Tuple


class AirQualityCache:
    """In-memory two-tier cache: fresh TTL and stale-recovery window."""

    def __init__(self, fresh_ttl_seconds: int = 300, stale_ttl_seconds: int = 7200) -> None:
        self.fresh_ttl = fresh_ttl_seconds
        self.stale_ttl = stale_ttl_seconds
        self._store: Dict[str, Tuple[float, Any]] = {}

    def get_fresh(self, key: str) -> Optional[Any]:
        item = self._store.get(key)
        if not item:
            return None
        ts, value = item
        if (time.monotonic() - ts) <= self.fresh_ttl:
            return value
        return None

    def get_stale(self, key: str) -> Optional[Tuple[Any, int]]:
        item = self._store.get(key)
        if not item:
            return None
        ts, value = item
        age_seconds = int(time.monotonic() - ts)
        if age_seconds <= self.stale_ttl:
            return value, age_seconds
        return None

    def set(self, key: str, value: Any) -> None:
        self._store[key] = (time.monotonic(), value)

    def clear(self) -> None:
        self._store.clear()


global_cache = AirQualityCache()
