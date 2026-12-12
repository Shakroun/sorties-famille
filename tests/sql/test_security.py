import uuid

import psycopg
import pytest

from tests.sql.test_events_near import add_event
from tests.sql.test_rls import as_role


def new_user(db):
    u = str(uuid.uuid4())
    db.execute("insert into auth.users (id) values (%s)", (u,))
    return u


def test_anonymous_visitor_cannot_report(db):
    add_event(db, "e1")
    as_role(db, "anon")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("insert into reports (event_id, reason, device_id) values ('e1','erreur','fake')")
    db.execute("reset role")


def test_signed_in_user_reports_only_under_own_id(db):
    add_event(db, "e1")
    u = new_user(db)
    db.execute("grant usage on schema auth to authenticated")
    as_role(db, "authenticated", u)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("insert into reports (event_id, reason, device_id) values ('e1','erreur','someone-else')")
    db.execute("insert into reports (event_id, reason, device_id) values ('e1','erreur',%s)", (u,))
    with pytest.raises(psycopg.errors.UniqueViolation):
        db.execute("insert into reports (event_id, reason, device_id) values ('e1','annule',%s)", (u,))
    db.execute("reset role")


def test_activity_is_deleted_with_the_account(db):
    u = new_user(db)
    db.execute("insert into activity (user_id, device_id, kind) values (%s,'d','visit')", (u,))
    db.execute("delete from auth.users where id = %s", (u,))
    assert db.execute("select count(*) from activity").fetchone()[0] == 0


def test_push_endpoint_must_be_https(db):
    u = new_user(db)
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("""insert into profiles (user_id, push_subscription) values (%s, '{"endpoint":"http://169.254.169.254/x"}')""", (u,))
    db.execute("""insert into profiles (user_id, push_subscription) values (%s, '{"endpoint":"https://fcm.googleapis.com/x"}')""", (u,))


def test_oversized_texts_are_refused(db):
    u = new_user(db)
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("insert into profiles (user_id, commune) values (%s, %s)", (u, "x" * 500))
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("""insert into saved_events (user_id, event_id, title, starts_at, ends_at)
                      values (%s, 'e', %s, now(), now())""", (u, "x" * 2000))


def test_service_functions_closed_to_visitors(db):
    as_role(db, "anon")
    for sql in ("select * from due_reminders(now())", "select mark_reminded(1, '2h')", "select * from my_profile()"):
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            db.execute(sql)
    db.execute("reset role")


def test_events_near_returns_at_most_the_limit(db):
    from datetime import datetime, timedelta, timezone
    base = datetime(2099, 1, 3, 10, tzinfo=timezone.utc)
    for i in range(30):
        add_event(db, f"e{i}", start=base + timedelta(minutes=i))
    n = db.execute("select count(*) from events_near(48.9372, 2.1644, 30, %s, %s, 15, '{}', '{}')",
                   (base - timedelta(hours=1), base + timedelta(days=1))).fetchone()[0]
    assert n == 30
    from tests.sql import conftest  # noqa: F401
    assert db.execute("select count(*) from events_near(48.9372, 2.1644, 30, %s, %s, 15, '{}', '{}', 10)",
                      (base - timedelta(hours=1), base + timedelta(days=1))).fetchone()[0] == 10
