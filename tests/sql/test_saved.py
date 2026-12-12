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
               (u, '{"endpoint":"https://fcm.googleapis.com/fcm/send/x"}' if sub else None))
    return u


def save(db, u, eid, starts, remind=("2h",), created=None):
    db.execute("""insert into saved_events (user_id, event_id, title, starts_at, ends_at, commune, source_url, remind, created_at)
                  values (%s,%s,'Atelier',%s,%s,'Houilles','https://ex.org',%s,%s)""",
               (u, eid, starts, starts + timedelta(hours=2), list(remind), created or NOW - timedelta(days=1)))


def test_due_reminders_two_hours_before_once(db):
    u = user(db)
    save(db, u, "soon", NOW + timedelta(hours=1, minutes=50))
    save(db, u, "later", NOW + timedelta(hours=5))
    save(db, u, "past", NOW - timedelta(hours=1))
    rows = db.execute("select event_id, code from due_reminders(%s)", (NOW,)).fetchall()
    assert rows == [("soon", "2h")]
    db.execute("select mark_reminded(id, '2h') from saved_events where event_id='soon'")
    assert db.execute("select count(*) from due_reminders(%s)", (NOW,)).fetchone()[0] == 0


def test_several_reminders_each_sent_at_its_time(db):
    u = user(db)
    start = NOW + timedelta(minutes=55)
    save(db, u, "e", start, remind=("30m", "1h", "3h"))
    # à NOW : 1 h avant est passé depuis 5 min -> dû ; 3 h avant est trop vieux (plus de 45 min) -> ignoré ; 30 min pas encore
    assert db.execute("select code from due_reminders(%s)", (NOW,)).fetchall() == [("1h",)]
    db.execute("select mark_reminded(id, '1h') from saved_events")
    later = NOW + timedelta(minutes=26)
    assert db.execute("select code from due_reminders(%s)", (later,)).fetchall() == [("30m",)]


def test_eve_reminder_at_19h_paris_the_day_before(db):
    u = user(db)
    start = datetime(2026, 12, 13, 9, tzinfo=timezone.utc)  # dimanche 10 h à Paris
    save(db, u, "e", start, remind=("veille",))
    at = datetime(2026, 12, 12, 18, 5, tzinfo=timezone.utc)  # samedi 19 h 05 à Paris
    assert db.execute("select code from due_reminders(%s)", (at,)).fetchall() == [("veille",)]
    assert db.execute("select count(*) from due_reminders(%s)", (at - timedelta(minutes=10),)).fetchone()[0] == 0


def test_reminder_time_before_saving_is_never_sent(db):
    u = user(db)
    save(db, u, "e", NOW + timedelta(minutes=100), remind=("2h",), created=NOW - timedelta(minutes=5))
    # 2 h avant = NOW - 20 min, mais la sortie a été gardée à NOW - 5 min : trop tard pour ce rappel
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
