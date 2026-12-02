"""Durable history store for saved predictions, scenarios and their real outcomes.

Uses the platform-managed MySQL/TiDB database through DATABASE_URL in production and a
local SQLite file when DATABASE_URL is not set, so the same code runs in both places.
"""
from __future__ import annotations

import json
import ssl
import urllib.parse
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    Index,
    MetaData,
    String,
    Table,
    Text,
    case,
    create_engine,
    func,
    select,
)
from sqlalchemy.engine import Engine

from .config import DATABASE_PATH, DATABASE_URL

metadata = MetaData()

entries = Table(
    "entries",
    metadata,
    Column("id", String(32), primary_key=True),
    Column("created_at", DateTime, nullable=False),
    Column("kind", String(16), nullable=False),
    Column("label", String(160)),
    Column("source", String(64)),
    Column("request_json", Text),
    Column("response_json", Text),
    Column("ct_prob", Float),
    Column("t_prob", Float),
    Column("predicted_winner", String(2)),
    Column("actual_winner", String(2)),
    Column("outcome_at", DateTime),
    Column("correct", Boolean),
    Index("idx_entries_created", "created_at"),
)


def _build_engine() -> Engine:
    if DATABASE_URL:
        parts = urllib.parse.urlsplit(DATABASE_URL)
        scheme = "mysql+pymysql" if parts.scheme in ("mysql", "mysql2") else parts.scheme
        # The platform DSN carries an `ssl` query flag that pymysql does not understand;
        # TiDB requires TLS, so pass a real SSL context instead.
        url = urllib.parse.urlunsplit((scheme, parts.netloc, parts.path, "", ""))
        kwargs: Dict[str, Any] = {
            "pool_pre_ping": True,
            "pool_recycle": 240,
            "pool_size": 5,
            "max_overflow": 5,
        }
        if scheme.startswith("mysql"):
            kwargs["connect_args"] = {"ssl": ssl.create_default_context(), "charset": "utf8mb4"}
        return create_engine(url, **kwargs)
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    return create_engine(
        f"sqlite:///{DATABASE_PATH}",
        connect_args={"check_same_thread": False},
        pool_pre_ping=True,
    )


engine: Engine = _build_engine()


def init_db() -> None:
    metadata.create_all(engine)


def ping() -> bool:
    try:
        with engine.connect() as conn:
            conn.execute(select(1))
        return True
    except Exception:  # noqa: BLE001 - health report must never raise
        return False


def _iso(value: Optional[datetime]) -> Optional[str]:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def _row_to_dict(row) -> Dict[str, Any]:
    item = dict(row._mapping)
    for key in ("request_json", "response_json"):
        raw = item.get(key)
        item[key.replace("_json", "")] = None
        if raw:
            try:
                item[key.replace("_json", "")] = json.loads(raw)
            except (TypeError, json.JSONDecodeError):
                item[key.replace("_json", "")] = None
        item.pop(key, None)
    item["created_at"] = _iso(item.get("created_at"))
    item["outcome_at"] = _iso(item.get("outcome_at"))
    item["correct"] = None if item["correct"] is None else bool(item["correct"])
    return item


def save_entry(
    kind: str,
    label: Optional[str],
    source: Optional[str],
    request: Optional[dict],
    response: Optional[dict],
) -> Dict[str, Any]:
    entry_id = uuid.uuid4().hex[:12]
    values = {
        "id": entry_id,
        "created_at": datetime.now(timezone.utc).replace(tzinfo=None),
        "kind": kind,
        "label": label,
        "source": source,
        "request_json": json.dumps(request) if request is not None else None,
        "response_json": json.dumps(response) if response is not None else None,
        "ct_prob": response.get("ct_win_probability") if response else None,
        "t_prob": response.get("t_win_probability") if response else None,
        "predicted_winner": response.get("predicted_winner") if response else None,
    }
    with engine.begin() as conn:
        conn.execute(entries.insert().values(**values))
    entry = get_entry(entry_id)
    assert entry is not None
    return entry


def list_entries(limit: int = 50, offset: int = 0, kind: Optional[str] = None) -> List[Dict[str, Any]]:
    query = select(entries).order_by(entries.c.created_at.desc()).limit(limit).offset(offset)
    if kind:
        query = query.where(entries.c.kind == kind)
    with engine.connect() as conn:
        rows = conn.execute(query).fetchall()
    return [_row_to_dict(r) for r in rows]


def get_entry(entry_id: str) -> Optional[Dict[str, Any]]:
    with engine.connect() as conn:
        row = conn.execute(select(entries).where(entries.c.id == entry_id)).fetchone()
    return _row_to_dict(row) if row else None


def set_outcome(entry_id: str, actual_winner: str) -> Optional[Dict[str, Any]]:
    entry = get_entry(entry_id)
    if entry is None:
        return None
    predicted = entry.get("predicted_winner")
    correct = None if predicted is None else predicted == actual_winner
    with engine.begin() as conn:
        conn.execute(
            entries.update()
            .where(entries.c.id == entry_id)
            .values(
                actual_winner=actual_winner,
                outcome_at=datetime.now(timezone.utc).replace(tzinfo=None),
                correct=correct,
            )
        )
    return get_entry(entry_id)


def stats() -> Dict[str, Any]:
    correct_sum = func.coalesce(func.sum(case((entries.c.correct.is_(True), 1), else_=0)), 0)
    with engine.connect() as conn:
        total = conn.scalar(select(func.count()).select_from(entries)) or 0
        predictions = conn.scalar(
            select(func.count()).select_from(entries).where(entries.c.kind == "prediction")
        ) or 0
        scenarios = conn.scalar(
            select(func.count()).select_from(entries).where(entries.c.kind == "scenario")
        ) or 0
        graded_row = conn.execute(
            select(func.count(), correct_sum).select_from(entries).where(entries.c.correct.is_not(None))
        ).one()
        avg = conn.scalar(
            select(func.avg(func.abs(entries.c.t_prob - 0.5) * 2)).where(entries.c.kind == "prediction")
        )
    graded, graded_correct = int(graded_row[0] or 0), int(graded_row[1] or 0)
    return {
        "total": total,
        "predictions": predictions,
        "scenarios": scenarios,
        "graded": graded,
        "graded_correct": graded_correct,
        "graded_accuracy": round(graded_correct / graded, 4) if graded else None,
        "avg_confidence": round(float(avg), 4) if avg is not None else None,
    }
