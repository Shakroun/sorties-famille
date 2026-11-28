"""Source DATAtourisme : export CSV simplifié des fêtes et manifestations (data.gouv.fr)."""
from __future__ import annotations

import csv
import io
from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

from collector.geocode import fill_coords
from collector.models import Event

PARIS = ZoneInfo("Europe/Paris")


def _get(row: dict, *names):
    for n in names:
        v = row.get(n)
        if v not in (None, ""):
            return v.strip()
    return None


def _date(s: str | None, end: bool) -> datetime | None:
    if not s:
        return None
    try:
        d = datetime.fromisoformat(s[:19])
    except ValueError:
        return None
    if len(s) <= 10:
        d = datetime.combine(d.date(), time(23, 59, 59) if end else time(0, 0))
    return d.replace(tzinfo=PARIS) if d.tzinfo is None else d


def _float(s):
    try:
        return float(s) if s else None
    except ValueError:
        return None


def fetch_datatourisme(csv_url: str, session, now: datetime | None = None,
                       geocache: dict | None = None) -> list[Event]:
    now = now or datetime.now(timezone.utc)
    r = session.get(csv_url, timeout=120)
    r.raise_for_status()
    text = r.content.decode("utf-8-sig") if isinstance(r.content, bytes) else r.text
    dialect = csv.Sniffer().sniff(text[:5000], delimiters=",;\t")
    events = []
    for row in csv.DictReader(io.StringIO(text), dialect=dialect):
        start = _date(_get(row, "startdate", "start_date", "date_debut"), end=False)
        end = _date(_get(row, "enddate", "end_date", "date_fin"), end=True) or start
        uid = _get(row, "id", "uri")
        title = _get(row, "label", "nom", "title")
        if not (start and end and uid and title) or end < now:
            continue
        events.append(Event(
            id=f"datatourisme:{uid}", source="datatourisme", source_id=uid,
            title=title, description_raw=_get(row, "comment", "description") or "",
            starts_at=start, ends_at=end,
            source_url=_get(row, "web", "url", "website") or uid,
            address=_get(row, "street", "adresse"), commune=_get(row, "city", "commune"),
            postcode=_get(row, "postalcode", "postal_code", "code_postal"),
            lat=_float(_get(row, "latitude", "lat")), lon=_float(_get(row, "longitude", "lon")),
            organizer=_get(row, "organizer", "organisateur"),
            image_license_open=True,
        ))
    return fill_coords(events, session, geocache if geocache is not None else {})
