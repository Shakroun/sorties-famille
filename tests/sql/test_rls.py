import uuid

import psycopg
import pytest

from tests.sql.test_events_near import add_event


def as_role(db, role, uid=None):
    db.execute(f"set role {role}")
    db.execute("select set_config('request.jwt.claim.sub', %s, false)", (uid or "",))


def test_anon_cannot_read_reports_activity_profiles(db):
    add_event(db, "e1")
    db.execute("insert into reports (event_id, reason, device_id) values ('e1','erreur','d')")
    as_role(db, "anon")
    for t in ("reports", "activity", "profiles", "children"):
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            db.execute(f"select * from {t}").fetchall()
    db.execute("reset role")


def test_anon_cannot_update_events_or_run_weekly(db):
    add_event(db, "e1")
    as_role(db, "anon")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("update events set hidden = true where id = 'e1'")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("select * from weekly_recipients()")
    db.execute("reset role")


def test_signed_in_report_runs_trigger(db):
    add_event(db, "e1")
    u = str(uuid.uuid4())
    db.execute("insert into auth.users (id) values (%s)", (u,))
    db.execute("grant usage on schema auth to authenticated")
    as_role(db, "authenticated", u)
    db.execute("insert into reports (event_id, reason, device_id) values ('e1','annule',%s)", (u,))
    db.execute("reset role")
    assert db.execute("select report_count from events where id='e1'").fetchone()[0] == 1


def test_user_sees_only_own_profile(db):
    u1, u2 = str(uuid.uuid4()), str(uuid.uuid4())
    for u in (u1, u2):
        db.execute("insert into auth.users (id) values (%s)", (u,))
        db.execute("insert into profiles (user_id, commune) values (%s, %s)", (u, u[:4]))
    db.execute("grant usage on schema auth to authenticated")
    as_role(db, "authenticated", u1)
    rows = db.execute("select user_id::text from profiles").fetchall()
    db.execute("reset role")
    assert rows == [(u1,)]


def test_my_profile_returns_coordinates_of_current_user(db):
    u1 = str(uuid.uuid4())
    db.execute("insert into auth.users (id) values (%s)", (u1,))
    db.execute("""insert into profiles (user_id, commune, commune_insee, home, radius_km)
                  values (%s,'Houilles','78311',ST_SetSRID(ST_MakePoint(2.18,48.92),4326)::geography, 20)""", (u1,))
    db.execute("insert into children (user_id, birth_year) values (%s, 2019)", (u1,))
    db.execute("grant usage on schema auth to authenticated")
    as_role(db, "authenticated", u1)
    row = db.execute("select commune, commune_insee, lat, lon, radius_km, birth_years from my_profile()").fetchone()
    db.execute("reset role")
    assert row[0] == "Houilles" and row[1] == "78311" and round(row[2], 2) == 48.92 and row[4] == 20 and row[5] == [2019]


def test_service_role_can_write_events(db):
    db.execute("set role service_role")
    add_event(db, "svc")
    n = db.execute("select count(*) from weekly_recipients()").fetchone()[0]
    db.execute("reset role")
    assert n == 0
