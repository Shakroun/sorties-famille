"""Enregistrement des événements dans Supabase."""
from __future__ import annotations

from datetime import datetime, timezone

from collector.models import Event

# Colonnes envoyées : jamais `hidden` ni `report_count` (gérés par les signalements).
COLUMNS = ("id", "source", "source_id", "title", "summary", "address", "commune", "postcode",
           "price_min", "is_free", "age_min", "age_max", "category", "organizer", "is_municipal",
           "source_url", "image_url", "dedupe_key")
BATCH = 500


def _utc(d: datetime) -> str:
    return d.astimezone(timezone.utc).isoformat()


def to_row(e: Event, seen_at: datetime | None = None) -> dict:
    seen_at = seen_at or datetime.now(timezone.utc)
    row = {c: getattr(e, c) for c in COLUMNS}
    row["starts_at"] = _utc(e.starts_at)
    row["ends_at"] = _utc(e.ends_at)
    row["geom"] = f"SRID=4326;POINT({e.lon} {e.lat})"
    row["updated_at"] = _utc(seen_at)
    row["last_seen_at"] = _utc(seen_at)
    return row


def prune_stale(client, source: str, source_id_prefix: str, seen_at: datetime, now: datetime) -> None:
    """Supprime les événements à venir d'une source qui n'ont pas été revus lors de cette collecte
    (annulés, déplacés, ou fusionnés dans un doublon d'une autre source)."""
    q = client.table("events").delete().eq("source", source)
    if source_id_prefix:
        q = q.like("source_id", f"{source_id_prefix}%")
    q.lt("last_seen_at", _utc(seen_at)).gte("ends_at", _utc(now)).execute()


def upsert_events(client, events: list[Event], seen_at: datetime | None = None) -> int:
    seen_at = seen_at or datetime.now(timezone.utc)
    rows = [to_row(e, seen_at) for e in events]
    for i in range(0, len(rows), BATCH):
        client.table("events").upsert(rows[i:i + BATCH], on_conflict="id").execute()
    return len(rows)
