"""Détection et fusion des doublons entre sources."""
from __future__ import annotations

import hashlib
import re
from dataclasses import fields, replace
from zoneinfo import ZoneInfo

from collector.classify import norm
from collector.models import Event

PARIS = ZoneInfo("Europe/Paris")
SOURCE_RANK = {"openagenda": 0, "datatourisme": 1}
MERGEABLE = [f.name for f in fields(Event) if f.name not in ("id", "source", "source_id", "dedupe_key")]


def _clean(s: str | None) -> str:
    return re.sub(r"[^a-z0-9]", "", norm(s))


def dedupe_key(e: Event) -> str:
    day = e.starts_at.astimezone(PARIS).date().isoformat()
    raw = f"{_clean(e.title)}|{day}|{_clean(e.commune)}"
    return hashlib.sha1(raw.encode()).hexdigest()


def _filled(e: Event) -> int:
    return sum(getattr(e, n) not in (None, "", False) for n in MERGEABLE)


def merge(events: list[Event]) -> list[Event]:
    groups: dict[str, list[Event]] = {}
    for e in events:
        groups.setdefault(dedupe_key(e), []).append(e)
    out = []
    for key, group in groups.items():
        group.sort(key=lambda e: (SOURCE_RANK.get(e.source, 9), -_filled(e)))
        best = group[0]
        updates = {}
        for n in MERGEABLE:
            if getattr(best, n) in (None, ""):
                for other in group[1:]:
                    if getattr(other, n) not in (None, ""):
                        updates[n] = getattr(other, n)
                        break
        out.append(replace(best, dedupe_key=key, **updates))
    return out
