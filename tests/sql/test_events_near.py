from datetime import datetime, timedelta, timezone

import psycopg
import pytest

# Sartrouville
LAT, LON = 48.9372, 2.1644
NOW = datetime(2026, 12, 3, 12, tzinfo=timezone.utc)
SAT = datetime(2026, 12, 5, 23, tzinfo=timezone.utc)  # samedi 6/12 00h Paris
SUN_END = datetime(2026, 12, 7, 22, 59, 59, tzinfo=timezone.utc)


def add_event(db, id, *, lat=LAT, lon=LON, start=SAT + timedelta(hours=10), end=None,
              price=None, free=None, age_min=None, age_max=None, municipal=False, category="atelier"):
    end = end or start + timedelta(hours=2)
    db.execute(
        """insert into events (id, source, source_id, title, starts_at, ends_at, commune, geom,
             price_min, is_free, age_min, age_max, category, is_municipal, source_url, dedupe_key)
           values (%s,'test',%s,%s,%s,%s,'X', ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,
                   %s,%s,%s,%s,%s,%s,'https://ex.org',%s)""",
        (id, id, id, start, end, lon, lat, price, free, age_min, age_max, category, municipal, id),
    )


def near(db, radius=30, max_price=15, ages=(), cats=(), date_from=SAT, date_to=SUN_END):
    rows = db.execute(
        "select id from events_near(%s,%s,%s,%s,%s,%s,%s::int[],%s::text[])",
        (LAT, LON, radius, date_from, date_to, max_price, list(ages), list(cats)),
    ).fetchall()
    return [r[0] for r in rows]


def test_radius_excludes_far_event(db):
    # ~35 km au nord (0.315° de latitude)
    add_event(db, "far", lat=LAT + 0.315)
    assert "far" not in near(db, radius=30)
    assert "far" in near(db, radius=40)


def test_price_filter_keeps_free_and_unknown(db):
    add_event(db, "cher", price=20, free=False)
    add_event(db, "gratuit", price=0, free=True)
    add_event(db, "inconnu")
    add_event(db, "cinq", price=5, free=False)
    ids = near(db)
    assert "cher" not in ids
    assert "gratuit" in ids
    assert ids.index("cinq") < ids.index("inconnu")


def test_age_matches_any_child(db):
    add_event(db, "6-10", age_min=6, age_max=10)
    assert "6-10" in near(db, ages=(3, 8))
    assert "6-10" not in near(db, ages=(3, 4))


def test_municipal_first(db):
    add_event(db, "prive", start=SAT + timedelta(hours=10))
    add_event(db, "mairie", start=SAT + timedelta(hours=15), municipal=True)
    assert near(db)[:2] == ["mairie", "prive"]


def test_hidden_after_three_reports(db):
    add_event(db, "e1")
    for d in ("a", "b", "c"):
        db.execute("insert into reports (event_id, reason, device_id) values ('e1','erreur',%s)", (d,))
    hidden, count = db.execute("select hidden, report_count from events where id='e1'").fetchone()
    assert hidden is True and count == 3
    assert "e1" not in near(db)
    with pytest.raises(psycopg.errors.UniqueViolation):
        db.execute("insert into reports (event_id, reason, device_id) values ('e1','annule','a')")


def test_ongoing_event_included(db):
    add_event(db, "long", start=SAT - timedelta(days=3), end=SAT + timedelta(days=5))
    assert "long" in near(db)
