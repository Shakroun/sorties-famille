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


def _base(e: Event) -> str:
    day = e.starts_at.astimezone(PARIS).date().isoformat()
    return f"{_clean(e.title)}|{day}|{_clean(e.commune)}"


def _time(e: Event) -> str:
    """Heure locale de début, ou « jour » quand la source ne donne que la date (00:00)."""
    t = e.starts_at.astimezone(PARIS)
    return "jour" if (t.hour, t.minute) == (0, 0) else f"{t:%H:%M}"


def dedupe_key(e: Event) -> str:
    return hashlib.sha1(f"{_base(e)}|{_time(e)}".encode()).hexdigest()


def _filled(e: Event) -> int:
    return sum(getattr(e, n) not in (None, "", False) for n in MERGEABLE)


def merge(events: list[Event]) -> list[Event]:
    # 1) par titre + jour + commune ; 2) une séance par heure ; 3) une entrée « jour entier »
    #    rejoint la première séance horaire du même jour (même événement vu par une autre source).
    by_base: dict[str, dict[str, list[Event]]] = {}
    for e in events:
        by_base.setdefault(_base(e), {}).setdefault(_time(e), []).append(e)
    groups: dict[str, list[Event]] = {}
    for slots in by_base.values():
        allday = slots.pop("jour", [])
        timed = sorted(slots)
        if allday and timed:
            slots[timed[0]].extend(allday)
        elif allday:
            slots["jour"] = allday
        for g in slots.values():
            ref = next((x for x in g if _time(x) != "jour"), g[0])
            groups[dedupe_key(ref)] = g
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
        if any(x.booking_required for x in group):
            updates["booking_required"] = True
        out.append(replace(best, dedupe_key=key, **updates))
    return out
