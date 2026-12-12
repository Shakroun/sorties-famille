from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

CATEGORIES = ("atelier", "spectacle", "fete", "sport", "nature", "culture", "autre")


@dataclass
class Event:
    """Un événement normalisé, quelle que soit sa source (miroir de la table `events`)."""

    id: str
    source: str
    source_id: str
    title: str
    starts_at: datetime
    ends_at: datetime
    source_url: str
    description_raw: str = ""
    summary: str = ""
    address: str | None = None
    commune: str | None = None
    postcode: str | None = None
    lat: float | None = None
    lon: float | None = None
    price_min: float | None = None
    is_free: bool | None = None
    age_min: int | None = None
    age_max: int | None = None
    category: str = "autre"
    organizer: str | None = None
    is_municipal: bool = False
    image_url: str | None = None
    image_license_open: bool = False
    dedupe_key: str = ""
    booking_required: bool = False
    booking_url: str | None = None
