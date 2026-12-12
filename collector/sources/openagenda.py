"""Source OpenAgenda (API v2)."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from collector.geocode import fill_coords
from collector.models import Event

BASE = "https://api.openagenda.com/v2/agendas"
HORIZON_DAYS = 60
SKIP_STATUS = {4, 6}  # reporté, annulé
PERMANENT_SPAN_DAYS = 90   # du premier au dernier créneau
PERMANENT_MAX_TIMINGS = 30  # au-delà : horaires d'ouverture d'un lieu, pas un événement
log = logging.getLogger(__name__)


def _fr(field) -> str:
    if isinstance(field, dict):
        return field.get("fr") or next(iter(field.values()), "") or ""
    return field or ""


def _dt(s: str) -> datetime:
    return datetime.fromisoformat(s)


def _to_events(raw: dict, agenda_uid: str, now: datetime) -> list[Event]:
    if raw.get("status", 1) in SKIP_STATUS or raw.get("attendanceMode", 1) == 2:
        return []
    timings = raw.get("timings") or []
    if timings:
        first = min(_dt(t["begin"]) for t in timings)
        last = max(_dt(t["end"]) for t in timings)
        if last - first >= timedelta(days=PERMANENT_SPAN_DAYS) or len(timings) >= PERMANENT_MAX_TIMINGS:
            return []
    loc = raw.get("location") or {}
    age = raw.get("age") or {}
    img = raw.get("image") or {}
    desc = " ".join(p for p in (_fr(raw.get("description")), _fr(raw.get("longDescription")),
                                _fr(raw.get("conditions"))) if p)
    booking = next((str(r.get("value")) for r in (raw.get("registration") or [])
                    if isinstance(r, dict) and r.get("type") == "link"
                    and str(r.get("value", "")).lower().startswith(("https://", "http://"))), None)
    url = raw.get("canonicalUrl") or f"https://openagenda.com/agendas/{agenda_uid}/events/{raw.get('slug') or raw['uid']}"
    out = []
    for t in timings:
        start, end = _dt(t["begin"]), _dt(t["end"])
        if end < now or start > now + timedelta(days=HORIZON_DAYS):
            continue
        out.append(Event(
            id=f"openagenda:{agenda_uid}:{raw['uid']}:{start.astimezone(timezone.utc).isoformat()}",
            source="openagenda", source_id=f"{agenda_uid}:{raw['uid']}",
            title=_fr(raw.get("title")), description_raw=desc,
            summary=_fr(raw.get("description")),
            starts_at=start, ends_at=end, source_url=url,
            address=loc.get("address"), commune=loc.get("city"), postcode=loc.get("postalCode"),
            lat=loc.get("latitude"), lon=loc.get("longitude"),
            age_min=age.get("min"), age_max=age.get("max"),
            organizer=loc.get("name"),
            image_url=(img.get("base", "") + img["filename"]) if img.get("filename") else None,
            image_license_open=False,
            booking_url=booking,
        ))
    return out


def fetch_openagenda(agenda_uid: str, key: str, session, now: datetime | None = None,
                     geocache: dict | None = None, geocode: bool = True) -> tuple[list[Event], str]:
    now = now or datetime.now(timezone.utc)
    title = ""
    try:
        r = session.get(f"{BASE}/{agenda_uid}", params={"key": key}, timeout=20)
        r.raise_for_status()
        title = r.json().get("title") or ""
        if isinstance(title, dict):
            title = _fr(title)
    except Exception as exc:
        log.warning("titre de l'agenda %s indisponible : %s", agenda_uid, exc)

    events: list[Event] = []
    params: dict = {"key": key, "relative[]": ["ongoing", "upcoming"], "detailed": 1, "size": 300}
    while True:
        r = session.get(f"{BASE}/{agenda_uid}/events", params=params, timeout=30)
        r.raise_for_status()
        data = r.json()
        for raw in data.get("events") or []:
            events.extend(_to_events(raw, agenda_uid, now))
        after = data.get("after")
        if not after or not data.get("events"):
            break
        params["after[]"] = after
    return (fill_coords(events, session, geocache if geocache is not None else {}) if geocode else events), title
