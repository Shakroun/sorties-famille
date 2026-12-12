"""Règles de classement sans IA (phase 1)."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import replace
from datetime import timedelta

from collector.models import Event

SUMMARY_MAX = 300

PERMANENT_WORDS = ("visite libre", "exposition permanente", "horaires d'ouverture",
                   "ouvert tous les jours", "collection permanente")
CHILD_WORDS = ("enfant", "enfants", "jeune public", "famille", "familial", "a partir de",
               "conte", "atelier", "gouter", "kids", "parent")
CHILD_AGE_PATTERN = r"(?<!\w)(?:des|a partir de)\s+\d{1,2}\s*(?:ans|mois)"
ADULT_WORDS = ("soiree adulte", "reserve aux adultes", "+18", "interdit aux moins de")
CATEGORY_WORDS = (
    ("atelier", ("atelier", "initiation", "stage", "creatif")),
    ("spectacle", ("spectacle", "theatre", "marionnette", "concert", "cirque", "cinema")),
    ("fete", ("fete", "carnaval", "marche de noel", "festival", "kermesse")),
    ("sport", ("sport", "course", "tournoi", "randonnee")),
    ("nature", ("nature", "jardin", "ferme", "foret", "balade")),
    ("culture", ("musee", "exposition", "conte", "lecture", "mediatheque", "bibliotheque")),
)
MUNICIPAL_WORDS = ("mairie", "ville de", "commune de", "mediatheque", "bibliotheque municipale",
                   "centre culturel municipal", "maison de quartier", "cdc", "agglomeration",
                   "metropole")


def norm(text: str | None) -> str:
    """Minuscules, sans accents, apostrophes typographiques unifiées."""
    text = (text or "").replace("’", "'").lower()
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")


def _has_word(text: str, words) -> bool:
    return any(re.search(r"(?<!\w)" + re.escape(w) + r"(?!\w)", text) for w in words)


def _text(e: Event) -> str:
    return norm(f"{e.title} {e.description_raw}")


def extract_age(text: str) -> tuple[int | None, int | None]:
    t = norm(text)
    m = re.search(r"(?:de\s+)?(\d{1,2})\s*(?:-|a|à)\s*(\d{1,2})\s*ans", t)
    if m:
        return int(m.group(1)), int(m.group(2))
    m = re.search(r"(?:des|a partir de)\s+(\d{1,2})\s*ans", t)
    if m:
        return int(m.group(1)), None
    if "tout public" in t or "tous ages" in t:
        return 0, None
    return None, None


def extract_price(text: str) -> tuple[float | None, bool | None]:
    t = norm(text)
    if _has_word(t, ("gratuit", "gratuite", "entree libre", "acces libre")):
        return 0, True
    amounts = [float(a.replace(",", ".")) for a in re.findall(r"(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?)", t)]
    if amounts:
        return min(amounts), False
    return None, None


BOOKING_PATTERN = re.compile(
    r"(?<!\w)(?:sur (?:reservation|inscription)"
    r"|(?:reservations?|inscriptions?) (?:est |sont )?(?:obligatoires?|indispensables?|necessaires?|requises?)"
    r"|places limitees)(?!\w)"
)


def extract_booking(text: str) -> bool:
    """Vrai si le texte dit qu'il faut réserver ou s'inscrire (pas seulement « conseillé »)."""
    return BOOKING_PATTERN.search(norm(text)) is not None


def is_permanent(e: Event) -> bool:
    if e.ends_at - e.starts_at >= timedelta(days=90):
        return True
    return _has_word(_text(e), PERMANENT_WORDS)


def is_for_children(e: Event) -> bool:
    t = _text(e)
    if _has_word(t, ADULT_WORDS):
        return False
    if e.age_min is not None and e.age_min <= 12:
        return True
    if e.age_max is not None and e.age_max <= 12:
        return True
    return _has_word(t, CHILD_WORDS) or re.search(CHILD_AGE_PATTERN, t) is not None


def categorize(e: Event) -> str:
    t = _text(e)
    for cat, words in CATEGORY_WORDS:
        if any(w in t for w in words):
            return cat
    return "autre"


def is_municipal_org(organizer: str | None, agenda_title: str = "") -> bool:
    t = norm(f"{organizer or ''} {agenda_title}")
    return _has_word(t, MUNICIPAL_WORDS)


def _summary(text: str) -> str:
    text = " ".join(text.split())
    if len(text) <= SUMMARY_MAX:
        return text
    cut = text[: SUMMARY_MAX - 1]
    cut = cut[: cut.rfind(" ")] if " " in cut else cut
    return cut.rstrip(" ,;:.") + "…"


def _safe_url(url: str | None) -> str | None:
    """Seuls les liens http(s) sont gardés (jamais de « javascript: » ni « data: »)."""
    if url and len(url.strip()) <= 1000 and re.match(r"(?i)^https?://[^\s]+$", url.strip()):
        return url.strip()
    return None


def classify(e: Event, agenda_title: str = "") -> Event | None:
    """Renvoie l'événement complété, ou None s'il est rejeté."""
    if is_permanent(e) or not is_for_children(e):
        return None
    age_min, age_max = e.age_min, e.age_max
    if age_min is None and age_max is None:
        age_min, age_max = extract_age(f"{e.title} {e.description_raw}")
    if age_max is not None and age_max >= 18:  # « 99 ans » = pas d'âge maximum
        age_max = None
    price_min, is_free = e.price_min, e.is_free
    if price_min is None and is_free is None:
        price_min, is_free = extract_price(f"{e.title} {e.description_raw}")
    return replace(
        e,
        age_min=age_min, age_max=age_max, price_min=price_min, is_free=is_free,
        category=categorize(e),
        is_municipal=e.is_municipal or is_municipal_org(e.organizer, agenda_title),
        summary=_summary(e.summary or e.description_raw or e.title),
        image_url=_safe_url(e.image_url) if e.image_license_open else None,
        source_url=_safe_url(e.source_url) or "https://openagenda.com/",
        booking_required=e.booking_required or extract_booking(f"{e.title} {e.description_raw}"),
        booking_url=_safe_url(e.booking_url),
    )
