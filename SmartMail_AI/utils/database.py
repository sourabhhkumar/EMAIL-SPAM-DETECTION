"""SQLite persistence layer for SmartMail AI detection history and settings."""

from __future__ import annotations

import csv
import io
import json
import sqlite3
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from config import DB_PATH


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS analysis_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender TEXT NOT NULL DEFAULT '',
                subject TEXT NOT NULL DEFAULT '',
                body TEXT NOT NULL,
                cleaned_text TEXT NOT NULL DEFAULT '',
                prediction TEXT NOT NULL CHECK (prediction IN ('SPAM', 'HAM')),
                confidence REAL NOT NULL,
                spam_probability REAL NOT NULL,
                risk_level TEXT NOT NULL CHECK (risk_level IN ('Low', 'Medium', 'High')),
                model_used TEXT NOT NULL,
                top_indicators TEXT NOT NULL DEFAULT '[]',
                security_categories TEXT NOT NULL DEFAULT '[]',
                source TEXT NOT NULL DEFAULT 'single' CHECK (source IN ('single', 'bulk')),
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(analysis_history)").fetchall()}
        if "sender" not in cols:
            conn.execute("ALTER TABLE analysis_history ADD COLUMN sender TEXT NOT NULL DEFAULT ''")
        if "security_categories" not in cols:
            conn.execute("ALTER TABLE analysis_history ADD COLUMN security_categories TEXT NOT NULL DEFAULT '[]'")
        conn.commit()


def save_record(
    subject: str,
    body: str,
    cleaned_text: str,
    prediction: str,
    confidence: float,
    spam_probability: float,
    risk_level: str,
    model_used: str,
    top_indicators: List[Dict[str, Any]],
    source: str = "single",
    sender: str = "",
    security_categories: Optional[List[str]] = None,
) -> int:
    init_db()
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO analysis_history (
                sender, subject, body, cleaned_text, prediction, confidence, spam_probability,
                risk_level, model_used, top_indicators, security_categories, source, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                sender[:255],
                subject[:500],
                body[:20000],
                cleaned_text[:20000],
                prediction,
                float(confidence),
                float(spam_probability),
                risk_level,
                model_used,
                json.dumps(top_indicators[:15]),
                json.dumps((security_categories or [])[:12]),
                source,
                created_at,
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def fetch_history(
    search: str = "",
    prediction_filter: str = "ALL",
    from_date: str = "",
    to_date: str = "",
    sort_order: str = "newest",
    limit: int = 200,
) -> List[Dict[str, Any]]:
    init_db()
    conditions: List[str] = []
    params: List[Any] = []

    if prediction_filter in ("SPAM", "HAM"):
        conditions.append("prediction = ?")
        params.append(prediction_filter)

    if from_date.strip():
        conditions.append("substr(created_at, 1, 10) >= ?")
        params.append(from_date.strip())

    if to_date.strip():
        conditions.append("substr(created_at, 1, 10) <= ?")
        params.append(to_date.strip())

    if search.strip():
        like = f"%{search.strip()}%"
        conditions.append("(sender LIKE ? OR subject LIKE ? OR body LIKE ? OR model_used LIKE ?)")
        params.extend([like, like, like, like])

    order_sql = "ORDER BY id ASC" if sort_order == "oldest" else "ORDER BY id DESC"
    where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    query = f"SELECT * FROM analysis_history {where_sql} {order_sql} LIMIT ?"
    params.append(min(max(int(limit), 1), 1000))

    with get_connection() as conn:
        rows = conn.execute(query, params).fetchall()

    results: List[Dict[str, Any]] = []
    for row in rows:
        item = dict(row)
        try:
            item["top_indicators"] = json.loads(item.get("top_indicators") or "[]")
        except json.JSONDecodeError:
            item["top_indicators"] = []
        try:
            item["security_categories"] = json.loads(item.get("security_categories") or "[]")
        except json.JSONDecodeError:
            item["security_categories"] = []
        results.append(item)
    return results


def delete_record(record_id: int) -> bool:
    init_db()
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM analysis_history WHERE id = ?", (int(record_id),))
        conn.commit()
        return cur.rowcount > 0


def clear_history() -> int:
    init_db()
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM analysis_history")
        conn.commit()
        return int(cur.rowcount)


def export_history_csv() -> str:
    records = fetch_history(limit=1000)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "id",
            "created_at",
            "source",
            "sender",
            "prediction",
            "confidence",
            "spam_probability",
            "risk_level",
            "model_used",
            "security_categories",
            "subject",
            "body",
        ]
    )
    for rec in records:
        writer.writerow(
            [
                rec.get("id", ""),
                rec.get("created_at", ""),
                rec.get("source", ""),
                rec.get("sender", ""),
                rec.get("prediction", ""),
                rec.get("confidence", 0.0),
                rec.get("spam_probability", 0.0),
                rec.get("risk_level", ""),
                rec.get("model_used", ""),
                "; ".join(rec.get("security_categories", [])),
                rec.get("subject", ""),
                rec.get("body", ""),
            ]
        )
    return buf.getvalue()


def get_summary_stats() -> Dict[str, Any]:
    init_db()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN prediction = 'SPAM' THEN 1 ELSE 0 END) AS spam,
                SUM(CASE WHEN prediction = 'HAM' THEN 1 ELSE 0 END) AS ham,
                AVG(confidence) AS avg_confidence
            FROM analysis_history
            """
        ).fetchone()

    total = int(row["total"] or 0)
    spam = int(row["spam"] or 0)
    ham = int(row["ham"] or 0)
    avg_conf: Optional[float] = row["avg_confidence"]

    return {
        "total": total,
        "spam": spam,
        "ham": ham,
        "spam_pct": round((spam / total) * 100, 1) if total > 0 else 0.0,
        "avg_confidence": round(float(avg_conf or 0.0) * 100, 1),
    }


def get_today_count() -> Dict[str, Any]:
    init_db()
    today = datetime.now(timezone.utc).date().isoformat()
    yesterday = (datetime.now(timezone.utc).date() - timedelta(days=1)).isoformat()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT
                SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 ELSE 0 END) AS today_cnt,
                SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 ELSE 0 END) AS yesterday_cnt
            FROM analysis_history
            """,
            (today, yesterday),
        ).fetchone()
    today_cnt = int(row["today_cnt"] or 0)
    yesterday_cnt = int(row["yesterday_cnt"] or 0)
    trend_pct = (
        round(((today_cnt - yesterday_cnt) / yesterday_cnt) * 100, 1)
        if yesterday_cnt > 0
        else None
    )
    return {"today": today_cnt, "yesterday": yesterday_cnt, "trend_pct": trend_pct}


def get_time_trends() -> Dict[str, List[Dict[str, Any]]]:
    """Return daily, weekly, and monthly total/spam/ham counts directly from SQLite."""
    init_db()
    with get_connection() as conn:
        daily = conn.execute(
            """
            SELECT substr(created_at, 1, 10) AS period,
                   COUNT(*) AS total,
                   SUM(CASE WHEN prediction = 'SPAM' THEN 1 ELSE 0 END) AS spam,
                   SUM(CASE WHEN prediction = 'HAM' THEN 1 ELSE 0 END) AS ham
            FROM analysis_history
            GROUP BY period
            ORDER BY period DESC
            LIMIT 14
            """
        ).fetchall()
        weekly = conn.execute(
            """
            SELECT strftime('%Y-W%W', created_at) AS period,
                   COUNT(*) AS total,
                   SUM(CASE WHEN prediction = 'SPAM' THEN 1 ELSE 0 END) AS spam,
                   SUM(CASE WHEN prediction = 'HAM' THEN 1 ELSE 0 END) AS ham
            FROM analysis_history
            GROUP BY period
            ORDER BY period DESC
            LIMIT 12
            """
        ).fetchall()
        monthly = conn.execute(
            """
            SELECT substr(created_at, 1, 7) AS period,
                   COUNT(*) AS total,
                   SUM(CASE WHEN prediction = 'SPAM' THEN 1 ELSE 0 END) AS spam,
                   SUM(CASE WHEN prediction = 'HAM' THEN 1 ELSE 0 END) AS ham
            FROM analysis_history
            GROUP BY period
            ORDER BY period DESC
            LIMIT 12
            """
        ).fetchall()

    return {
        "daily": [dict(r) for r in reversed(daily)],
        "weekly": [dict(r) for r in reversed(weekly)],
        "monthly": [dict(r) for r in reversed(monthly)],
    }


def get_spam_distribution() -> List[Dict[str, Any]]:
    """Bucket saved predictions by model spam probability into 5 equal intervals."""
    init_db()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT
                SUM(CASE WHEN spam_probability < 0.2 THEN 1 ELSE 0 END) AS b0,
                SUM(CASE WHEN spam_probability >= 0.2 AND spam_probability < 0.4 THEN 1 ELSE 0 END) AS b1,
                SUM(CASE WHEN spam_probability >= 0.4 AND spam_probability < 0.6 THEN 1 ELSE 0 END) AS b2,
                SUM(CASE WHEN spam_probability >= 0.6 AND spam_probability < 0.8 THEN 1 ELSE 0 END) AS b3,
                SUM(CASE WHEN spam_probability >= 0.8 THEN 1 ELSE 0 END) AS b4
            FROM analysis_history
            """
        ).fetchone()

    return [
        {"range": "0–20%", "count": int(row["b0"] or 0)},
        {"range": "20–40%", "count": int(row["b1"] or 0)},
        {"range": "40–60%", "count": int(row["b2"] or 0)},
        {"range": "60–80%", "count": int(row["b3"] or 0)},
        {"range": "80–100%", "count": int(row["b4"] or 0)},
    ]


def get_top_spam_indicators(limit: int = 12) -> List[Dict[str, Any]]:
    """Count most common spam-weighted tokens from stored SPAM records."""
    records = fetch_history(prediction_filter="SPAM", limit=500)
    counter: Counter[str] = Counter()
    for rec in records:
        for ind in rec.get("top_indicators", []):
            if isinstance(ind, dict) and ind.get("direction") == "spam":
                token = str(ind.get("token", "")).strip()
                if token:
                    counter[token] += 1
    return [{"word": word, "count": count} for word, count in counter.most_common(limit)]


def get_setting(key: str, default: str = "") -> str:
    init_db()
    with get_connection() as conn:
        row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
    return str(row["value"]) if row else default


def set_setting(key: str, value: str) -> None:
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO app_settings (key, value, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """,
            (key, str(value), now),
        )
        conn.commit()


def reset_settings() -> None:
    init_db()
    with get_connection() as conn:
        conn.execute("DELETE FROM app_settings")
        conn.commit()
