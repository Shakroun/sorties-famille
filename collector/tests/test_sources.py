import json
from datetime import datetime, timezone
from pathlib import Path

import requests
import requests_mock as rm

from collector.geocode import geocode
from collector.models import Event
from collector.sources.datatourisme import fetch_datatourisme
from collector.sources.openagenda import fetch_openagenda

FIX = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 3, 12, tzinfo=timezone.utc)
OA = "https://api.openagenda.com/v2/agendas/555/events"
OA_AGENDA = "https://api.openagenda.com/v2/agendas/555"
GEO = "https://api-adresse.data.gouv.fr/search/"


def _oa(m):
    m.get(OA, json=json.loads((FIX / "openagenda_events.json").read_text()))
    m.get(OA_AGENDA, json={"uid": 555, "title": "Ville de Houilles"})
    m.get(GEO, json={"features": [{"geometry": {"coordinates": [2.16, 48.94]}}]})


def test_openagenda_one_event_per_timing():
    with rm.Mocker() as m:
        _oa(m)
        events, title = fetch_openagenda("555", "KEY", requests.Session(), now=NOW)
    ids = [e.id for e in events if e.source_id.startswith("555:101")]
    assert len(ids) == 2 and len(set(ids)) == 2
    assert title == "Ville de Houilles"


def test_openagenda_cancelled_skipped():
    with rm.Mocker() as m:
        _oa(m)
        events, _ = fetch_openagenda("555", "KEY", requests.Session(), now=NOW)
    assert not any("annulé" in e.title for e in events)


def test_openagenda_structured_age_wins():
    with rm.Mocker() as m:
        _oa(m)
        events, _ = fetch_openagenda("555", "KEY", requests.Session(), now=NOW)
    e = next(e for e in events if e.title == "Atelier peinture")
    assert (e.age_min, e.age_max) == (3, 6)
    assert "Gratuit" in e.description_raw  # conditions passed on for price rules
    assert e.commune == "Houilles" and e.lat == 48.926


def test_datatourisme_past_rows_dropped():
    with rm.Mocker() as m:
        m.get("https://ex.org/dt.csv", text=(FIX / "datatourisme_sample.csv").read_text())
        events = fetch_datatourisme("https://ex.org/dt.csv", requests.Session(), now=NOW)
    assert [e.title for e in events] == ["Marché de Noël des enfants"]
    assert events[0].commune == "Sartrouville" and events[0].source_url == "https://ville.fr/noel"


def test_missing_coords_geocoded():
    with rm.Mocker() as m:
        _oa(m)
        events, _ = fetch_openagenda("555", "KEY", requests.Session(), now=NOW)
    e = next(e for e in events if e.title == "Conte de Noël")
    assert (e.lat, e.lon) == (48.94, 2.16)


def test_geocode_failure_returns_none():
    with rm.Mocker() as m:
        m.get(GEO, json={"features": []})
        assert geocode(None, "Nulle-part", None, requests.Session(), {}) is None
        m.get(GEO, status_code=500)
        assert geocode("x", "y", None, requests.Session(), {}) is None


def test_openagenda_daily_opening_hours_treated_as_permanent():
    """Revue n°2 : un lieu qui publie des horaires quotidiens sur des mois est écarté."""
    from datetime import timedelta
    start = datetime(2026, 11, 1, 9, tzinfo=timezone.utc)
    timings = [{"begin": (start + timedelta(days=i)).isoformat(),
                "end": (start + timedelta(days=i, hours=8)).isoformat()} for i in range(120)]
    payload = {"events": [{"uid": 9, "title": {"fr": "Exposition dinosaures"}, "description": {"fr": "Pour enfants"},
                           "timings": timings, "location": {"city": "Paris", "latitude": 48.85, "longitude": 2.35}}],
               "after": None}
    with rm.Mocker() as m:
        m.get(OA, json=payload)
        m.get(OA_AGENDA, json={"title": "Musée"})
        events, _ = fetch_openagenda("555", "KEY", requests.Session(), now=NOW)
    assert events == []


def test_openagenda_two_week_holiday_workshop_kept():
    from datetime import timedelta
    start = datetime(2026, 12, 19, 9, tzinfo=timezone.utc)
    timings = [{"begin": (start + timedelta(days=i)).isoformat(),
                "end": (start + timedelta(days=i, hours=2)).isoformat()} for i in range(14)]
    payload = {"events": [{"uid": 10, "title": {"fr": "Stage cirque"}, "description": {"fr": "Pour enfants"},
                           "timings": timings, "location": {"city": "Houilles", "latitude": 48.92, "longitude": 2.18}}],
               "after": None}
    with rm.Mocker() as m:
        m.get(OA, json=payload)
        m.get(OA_AGENDA, json={"title": "Ville"})
        events, _ = fetch_openagenda("555", "KEY", requests.Session(), now=NOW)
    assert len(events) == 14


def test_datatourisme_official_format_one_event_per_period():
    with rm.Mocker() as m:
        m.get("https://ex.org/off.csv", text=(FIX / "datatourisme_official.csv").read_text())
        events = fetch_datatourisme("https://ex.org/off.csv", requests.Session(), now=NOW)
    titles = [e.title for e in events]
    assert titles == ["Atelier contes de Noël pour enfants"] * 2   # l'expo d'un an est écartée
    e = events[0]
    assert (e.commune, e.postcode) == ("Sartrouville", "78500")
    assert e.source_url == "https://ville.fr/contes"
    assert e.starts_at.date().isoformat() == "2026-12-12"
    assert e.id != events[1].id


def test_datatourisme_csv_url_resolved_from_data_gouv_when_missing():
    from collector.sources.datatourisme import resolve_csv_url
    api = {"resources": [
        {"title": "datatourisme-tour.csv", "format": "csv", "url": "https://ex.org/tour.csv"},
        {"title": "datatourisme-fma.csv", "format": "csv", "url": "https://ex.org/fma.csv"},
    ]}
    with rm.Mocker() as m:
        m.get("https://www.data.gouv.fr/api/1/datasets/5b598be088ee387c0c353714/", json=api)
        assert resolve_csv_url(requests.Session()) == "https://ex.org/fma.csv"


def test_datatourisme_falls_back_to_comma_when_sniffer_fails():
    header = "Nom_du_POI,Categories_de_POI,Latitude,Longitude,Adresse_postale,Code_postal_et_commune,Periodes_regroupees,Createur_de_la_donnee,SIT_diffuseur,Date_de_mise_a_jour,Contacts_du_POI,Classements_du_POI,Description,URI_ID_du_POI\n"
    long_desc = '"' + ("Atelier pour enfants, gratuit; " * 400) + '"'
    row = f"Atelier,x,48.9,2.1,,78500#Sartrouville,2026-12-12<->2026-12-12,OT,SIT,2026-11-20,,,{long_desc},https://data.datatourisme.fr/1/z\n"
    with rm.Mocker() as m:
        m.get("https://ex.org/big.csv", text=header + row)
        events = fetch_datatourisme("https://ex.org/big.csv", requests.Session(), now=NOW)
    assert [e.title for e in events] == ["Atelier"]


def test_openagenda_first_web_registration_link_is_the_booking_link():
    with rm.Mocker() as m:
        _oa(m)
        events, _ = fetch_openagenda("555", "KEY", requests.Session(), now=NOW)
    e = next(e for e in events if e.title == "Atelier peinture")
    assert e.booking_url == "https://billetterie.houilles.fr/atelier"
