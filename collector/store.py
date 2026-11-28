"""Enregistrement des événements dans Supabase."""
from __future__ import annotations

from datetime import datetime, timezone

from collector.models import Event

# Colonnes envoyées : jamais `hidden` ni `report_count` (gérés par les signalements).
COLUMNS = ("id", "source", "source_id", "title", "summary", "address", "commune", "postcode",
           "price_min", "is_free", "age_min", "age_max", "category", "organizer", "is_municipal",
           "source_url", "image_url", "dedupe_key")
BATCH = 500


def to_row(e: Event) -> dict:
    row = {c: getattr(e, c) for c in COLUMNS}
    row["starts_at"] = e.starts_at.isoformat()
    row["ends_at"] = e.ends_at.isoformat()
    row["geom"] = f"SRID=4326;POINT({e.lon} {e.lat})"
    row["updated_at"] = datetime.now(timezone.utc).isoformat()
    return row


def upsert_events(client, events: list[Event]) -> int:
    rows = [to_row(e) for e in events]
    for i in range(0, len(rows), BATCH):
        client.table("events").upsert(rows[i:i + BATCH], on_conflict="id").execute()
    return len(rows)
