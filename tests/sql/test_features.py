"""Nouveautés de décembre : réservation, avis des familles, lieux enregistrés."""
import json

import psycopg
import pytest

from tests.sql.test_events_near import LAT, LON, SAT, SUN_END, add_event
from tests.sql.test_rls import as_role
from tests.sql.test_security import new_user


def near_rows(db):
    cur = db.execute("select * from events_near(%s,%s,30,%s,%s,15,'{}'::int[],'{}'::text[])", (LAT, LON, SAT, SUN_END))
    cols = [c.name for c in cur.description]
    return {r[0]: dict(zip(cols, r)) for r in cur.fetchall()}


def saved(db, uid, event_id, title, commune="X", rating=None):
    db.execute("""insert into saved_events (user_id, event_id, title, starts_at, ends_at, commune, attended, rating)
                  values (%s,%s,%s, now() - interval '8 days', now() - interval '8 days', %s, %s, %s)""",
               (uid, event_id, title, commune, rating is not None, rating))


def test_events_near_returns_booking_fields(db):
    add_event(db, "e1")
    db.execute("update events set booking_required = true, booking_url = 'https://billetterie.fr/x' where id='e1'")
    r = near_rows(db)["e1"]
    assert r["booking_required"] is True and r["booking_url"] == "https://billetterie.fr/x"


def test_booking_link_must_be_a_web_link(db):
    add_event(db, "e1")
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("update events set booking_url = 'javascript:alert(1)' where id='e1'")


def test_likes_count_families_who_liked_the_same_outing_earlier(db):
    add_event(db, "e1")  # titre « e1 », commune « X »
    a, b, c, d = (new_user(db) for _ in range(4))
    saved(db, a, "old-1", "E1", rating="bien")          # même sortie, séance passée (casse différente)
    saved(db, b, "old-2", "e1", rating="bien")
    saved(db, c, "old-3", "e1", rating="moyen")         # « bof » : pas compté
    saved(db, d, "old-4", "e1", commune="Ailleurs", rating="bien")  # autre commune : pas la même sortie
    assert near_rows(db)["e1"]["likes"] == 2


def test_event_likes_open_to_visitors_and_returns_counts_only(db):
    add_event(db, "e1")
    add_event(db, "e2")
    saved(db, new_user(db), "old", "e1", rating="bien")
    as_role(db, "anon")
    rows = dict(db.execute("select id, likes from event_likes(array['e1','e2'])").fetchall())
    db.execute("reset role")
    assert rows == {"e1": 1, "e2": 0}


def test_extra_places_owner_only_and_at_most_three(db):
    u, other = new_user(db), new_user(db)
    db.execute("insert into profiles (user_id) values (%s), (%s)", (u, other))
    place = {"name": "Chez mamie", "label": "Houilles", "lat": 48.92, "lon": 2.18}
    as_role(db, "authenticated", u)
    db.execute("update profiles set extra_places = %s where user_id = %s", (json.dumps([place] * 3), u))
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("update profiles set extra_places = %s where user_id = %s", (json.dumps([place] * 4), u))
    n = db.execute("update profiles set extra_places = '[]' where user_id = %s", (other,)).rowcount
    db.execute("reset role")
    assert n == 0


def test_share_counters_accepted(db):
    for kind in ("share", "share_open"):
        db.execute("insert into activity (device_id, kind, event_id) values ('d', %s, 'e1')", (kind,))
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("insert into activity (device_id, kind) values ('d', 'nimporte')")


def test_saved_outing_keeps_its_kind_for_badges(db):
    u = new_user(db)
    db.execute("""insert into saved_events (user_id, event_id, title, starts_at, ends_at, category)
                  values (%s, 'e1', 't', now(), now(), 'culture')""", (u,))
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("""insert into saved_events (user_id, event_id, title, starts_at, ends_at, category)
                      values (%s, 'e2', 't', now(), now(), 'nimporte')""", (u,))
