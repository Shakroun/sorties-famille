"""Source DATAtourisme : export CSV simplifié des fêtes et manifestations (data.gouv.fr)."""
from __future__ import annotations

import csv
import io
import logging
import re
from datetime import timedelta
from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

from collector.geocode import fill_coords
from collector.models import Event

PARIS = ZoneInfo("Europe/Paris")
DATASET_API = "https://www.data.gouv.fr/api/1/datasets/5b598be088ee387c0c353714/"
HORIZON_DAYS = 60
PERMANENT_SPAN_DAYS = 90
log = logging.getLogger(__name__)


def resolve_csv_url(session) -> str | None:
    """Trouve l'export CSV quotidien des événements (FMA) sur data.gouv.fr."""
    data = session.get(DATASET_API, timeout=30).json()
    for r in data.get("resources") or []:
        title = (r.get("title") or "").lower()
        if (r.get("format") or "").lower() == "csv" and ("fma" in title or "evenement" in title or "événement" in title):
            return r.get("url")
    return None


def _periods(raw: str | None) -> list[tuple[str, str]]:
    """'2026-12-12<->2026-12-14|2026-12-19<->2026-12-19' → [(début, fin), …]"""
    out = []
    for part in (raw or "").split("|"):
        if "<->" in part:
            a, b = part.split("<->", 1)
            out.append((a.strip(), b.strip()))
        elif part.strip():
            out.append((part.strip(), part.strip()))
    return out


def _first_url(contacts: str | None) -> str | None:
    for token in re.split(r"[#|]|<>", contacts or ""):
        if token.startswith("http"):
            return token.strip()
    return None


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
                       geocache: dict | None = None, geocode: bool = True) -> list[Event]:
    now = now or datetime.now(timezone.utc)
    r = session.get(csv_url, timeout=120)
    r.raise_for_status()
    text = r.content.decode("utf-8-sig") if isinstance(r.content, bytes) else r.text
    first_line = text.split("\n", 1)[0]
    try:
        dialect = csv.Sniffer().sniff(first_line, delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel  # format officiel : virgule
    events = []
    reader = csv.DictReader(io.StringIO(text), dialect=dialect)
    log.info("DATAtourisme : colonnes %s", reader.fieldnames)
    for row in reader:
        if row.get("Periodes_regroupees") is not None or row.get("Nom_du_POI") is not None:
            events.extend(_official_row(row, now))
            continue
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
    return fill_coords(events, session, geocache if geocache is not None else {}) if geocode else events


def _official_row(row: dict, now: datetime) -> list[Event]:
    """Format officiel DATAtourisme (export simplifié FMA)."""
    uid = _get(row, "URI_ID_du_POI")
    title = _get(row, "Nom_du_POI")
    periods = [(p0, p1) for p0, p1 in ((_date(a, False), _date(b, True)) for a, b in _periods(_get(row, "Periodes_regroupees"))) if p0 and p1]
    if not (uid and title and periods):
        return []
    if max(p[1] for p in periods) - min(p[0] for p in periods) >= timedelta(days=PERMANENT_SPAN_DAYS):
        return []
    cp_commune = (_get(row, "Code_postal_et_commune") or "").split("#")
    postcode = cp_commune[0] if cp_commune and cp_commune[0] else None
    commune = cp_commune[1] if len(cp_commune) > 1 else None
    out = []
    for start, end in periods:
        if end < now or start > now + timedelta(days=HORIZON_DAYS):
            continue
        out.append(Event(
            id=f"datatourisme:{uid}:{start.date().isoformat()}", source="datatourisme", source_id=uid,
            title=title, description_raw=_get(row, "Description") or "",
            starts_at=start, ends_at=end,
            source_url=_first_url(_get(row, "Contacts_du_POI")) or uid,
            address=_get(row, "Adresse_postale"), commune=commune, postcode=postcode,
            lat=_float(_get(row, "Latitude")), lon=_float(_get(row, "Longitude")),
            organizer=_get(row, "Createur_de_la_donnee"),
            image_license_open=True,
        ))
    return out
