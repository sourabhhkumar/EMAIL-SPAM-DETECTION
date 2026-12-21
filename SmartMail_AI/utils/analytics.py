"""Date-filtered analytics helpers for SmartMail AI (Streamlit)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List


def filter_records_by_range(
    records: List[Dict[str, Any]],
    preset: str = "All Time",
) -> List[Dict[str, Any]]:
    if preset == "All Time" or not records:
        return records

    now = datetime.now(timezone.utc)
    if preset == "Today":
        cutoff = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif preset == "Last 7 Days":
        cutoff = now - timedelta(days=7)
    elif preset == "Last 30 Days":
        cutoff = now - timedelta(days=30)
    elif preset == "Last 90 Days":
        cutoff = now - timedelta(days=90)
    else:
        return records

    filtered: List[Dict[str, Any]] = []
    for rec in records:
        raw_ts = str(rec.get("created_at", ""))
        try:
            dt = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            if dt >= cutoff:
                filtered.append(rec)
        except ValueError:
            continue
    return filtered
