from datetime import datetime, timedelta, timezone

from collector.classify import (categorize, classify, extract_age, extract_price,
                                is_municipal_org, is_permanent)
from collector.models import Event

T0 = datetime(2026, 12, 6, 10, tzinfo=timezone.utc)


def ev(title="Atelier enfants", desc="", days=0, hours=2, **kw):
    return Event(id="t:1", source="test", source_id="1", title=title, description_raw=desc,
                 starts_at=T0, ends_at=T0 + timedelta(days=days, hours=hours),
                 source_url="https://ex.org", lat=48.9, lon=2.1, **kw)


def test_extract_age_formats():
    assert extract_age("Dès 4 ans") == (4, None)
    assert extract_age("à partir de 5 ans") == (5, None)
    assert extract_age("de 6 à 10 ans") == (6, 10)
    assert extract_age("4-8 ans") == (4, 8)
    assert extract_age("0-3 ans") == (0, 3)
    assert extract_age("Tout public") == (0, None)
    assert extract_age("Conférence") == (None, None)


def test_extract_price():
    assert extract_price("Entrée libre") == (0, True)
    assert extract_price("Tarif : 8 € / réduit 5,50 €") == (5.5, False)
    assert extract_price("Sur réservation") == (None, None)


def test_permanent_long_duration():
    assert is_permanent(ev(days=21)) is False
    assert is_permanent(ev(days=90)) is True


def test_permanent_keywords():
    assert is_permanent(ev(title="Exposition permanente du musée")) is True


def test_adult_only_rejected():
    assert classify(ev(title="Soirée adulte quiz", desc="Atelier")) is None


def test_not_for_children_rejected():
    assert classify(ev(title="Conseil municipal", desc="Séance publique")) is None


def test_municipal_detection():
    assert is_municipal_org("Médiathèque de Houilles") is True
    assert is_municipal_org("Les Ateliers de Léa SARL") is False
    assert is_municipal_org("", agenda_title="Ville de Sartrouville") is True


def test_summary_truncated():
    long = ("Un atelier pour enfants " * 60).strip()
    out = classify(ev(desc=long))
    assert out is not None
    assert len(out.summary) <= 300
    assert long.startswith(out.summary.rstrip("…").rstrip())
    assert not out.summary.rstrip("…").endswith(" ")


def test_categorize_first_match_wins():
    assert categorize(ev(title="Atelier conte et marionnettes")) == "atelier"
    assert categorize(ev(title="Fête de quartier")) == "fete"
    assert categorize(ev(title="Rencontre")) == "autre"


def test_classify_fills_fields_and_structured_values_win():
    out = classify(ev(title="Atelier peinture", desc="Dès 8 ans. Gratuit.", age_min=3, age_max=6,
                      organizer="Mairie de Houilles"))
    assert (out.age_min, out.age_max) == (3, 6)
    assert (out.price_min, out.is_free) == (0, True)
    assert out.is_municipal is True and out.category == "atelier"


def test_common_word_des_does_not_mean_children():
    assert classify(ev(title="Vente des livres", desc="Braderie des associations")) is None
    assert classify(ev(title="Lecture", desc="Dès 3 ans")) is not None


def test_adult_max_age_means_no_maximum():
    out = classify(ev(title="Atelier", age_min=8, age_max=99))
    assert (out.age_min, out.age_max) == (8, None)


def test_dangerous_source_links_are_dropped():
    from dataclasses import replace
    out = classify(replace(ev(), source_url="javascript:alert(1)"))
    assert out is not None and out.source_url.startswith("https://")
    assert classify(replace(ev(), source_url="https://ville.fr/a")).source_url == "https://ville.fr/a"


def test_booking_required_detected_in_text():
    from collector.classify import extract_booking
    for text in ("Gratuit sur inscription", "Réservation obligatoire au 01 02 03 04 05",
                 "Sur réservation uniquement", "Inscription obligatoire auprès de la médiathèque",
                 "Places limitées, réservation indispensable", "réservations nécessaires"):
        assert extract_booking(text) is True, text
    for text in ("Entrée libre", "Réservation conseillée", "Sans réservation", "Atelier peinture"):
        assert extract_booking(text) is False, text


def test_classify_sets_booking_and_keeps_only_safe_booking_link():
    e = classify(ev(desc="Sur inscription", booking_url="javascript:alert(1)"))
    assert e.booking_required is True and e.booking_url is None
    e = classify(ev(desc="Entrée libre", booking_url="https://billetterie.ville.fr/x"))
    assert e.booking_required is False and e.booking_url == "https://billetterie.ville.fr/x"


def test_overlong_links_are_dropped_not_sent_to_the_database():
    e = classify(ev(desc="Sur inscription", booking_url="https://ex.org/" + "a" * 1200))
    assert e.booking_url is None and e.booking_required is True
