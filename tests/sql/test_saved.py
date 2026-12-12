import uuid
from datetime import datetime, timedelta, timezone

import psycopg
import pytest

from tests.sql.test_events_near import add_event

NOW = datetime(2026, 12, 12, 10, tzinfo=timezone.utc)


def user(db, sub=True):
    u = str(uuid.uuid4())
    db.execute("insert into auth.users (id) values (%s)", (u,))
    db.execute("insert into profiles (user_id, push_subscription) values (%s, %s)",
               (u, '{"endpoint":"https://push/x"}' if sub else None))
    return u


def save(db, u, eid, starts):
    db.execute("""insert into saved_events (user_id, event_id, title, starts_at, ends_at, commune, source_url)
                  values (%s,%s,'Atelier',%s,%s,'Houilles','https://ex.org')""", (u, eid, starts, starts + timedelta(hours=2)))


def test_due_reminders_two_hours_before_once(db):
    u = user(db)
    save(db, u, "soon", NOW + timedelta(hours=1, minutes=50))
    save(db, u, "later", NOW + timedelta(hours=5))
    save(db, u, "past", NOW - timedelta(hours=1))
    rows = db.execute("select event_id from due_reminders(%s)", (NOW,)).fetchall()
    assert rows == [("soon",)]
    db.execute("select mark_reminded(id) from saved_events where event_id='soon'")
    assert db.execute("select count(*) from due_reminders(%s)", (NOW,)).fetchone()[0] == 0


def test_no_reminder_without_push_subscription(db):
    u = user(db, sub=False)
    save(db, u, "soon", NOW + timedelta(hours=1))
    assert db.execute("select count(*) from due_reminders(%s)", (NOW,)).fetchone()[0] == 0


def test_saved_events_are_private_and_unique(db):
    u1, u2 = user(db), user(db)
    save(db, u1, "e1", NOW + timedelta(days=1))
    with pytest.raises(psycopg.errors.UniqueViolation):
        save(db, u1, "e1", NOW + timedelta(days=1))
    db.execute("grant usage on schema auth to authenticated")
    db.execute("set role authenticated")
    db.execute("select set_config('request.jwt.claim.sub', %s, false)", (u2,))
    assert db.execute("select count(*) from saved_events").fetchone()[0] == 0
    db.execute("reset role")


def test_saved_events_survive_event_pruning(db):
    add_event(db, "gone")
    u = user(db)
    save(db, u, "gone", NOW + timedelta(days=1))
    db.execute("delete from events where id='gone'")
    assert db.execute("select count(*) from saved_events").fetchone()[0] == 1
