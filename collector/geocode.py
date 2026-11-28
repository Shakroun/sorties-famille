"""Géocodage gratuit via l'API Adresse (api-adresse.data.gouv.fr)."""
from __future__ import annotations

import logging

from collector.models import Event

API = "https://api-adresse.data.gouv.fr/search/"
log = logging.getLogger(__name__)


def geocode(address, commune, postcode, session, cache: dict) -> tuple[float, float] | None:
    q = " ".join(p for p in (address, postcode, commune) if p).strip()
    if not q:
        return None
    if q in cache:
        return cache[q]
    result = None
    try:
        r = session.get(API, params={"q": q, "limit": 1}, timeout=15)
        r.raise_for_status()
        feats = r.json().get("features") or []
        if feats:
            lon, lat = feats[0]["geometry"]["coordinates"]
            result = (float(lat), float(lon))
    except Exception as exc:  # réseau, JSON…
        log.warning("géocodage impossible pour %r : %s", q, exc)
    cache[q] = result
    return result


def fill_coords(events: list[Event], session, cache: dict) -> list[Event]:
    """Complète les coordonnées manquantes ; ignore les événements non localisables."""
    out = []
    for e in events:
        if e.lat is None or e.lon is None:
            found = geocode(e.address, e.commune, e.postcode, session, cache)
            if not found:
                continue
            e.lat, e.lon = found
        out.append(e)
    return out
