"""Deuxième revue de sécurité (relecteur indépendant, décembre 2026)."""
import json

import psycopg
import pytest

from tests.sql.test_events_near import add_event
from tests.sql.test_rls import as_role
from tests.sql.test_security import new_user


def report_as(db, uid, event_id="e1"):
    as_role(db, "authenticated", uid)
    db.execute("insert into reports (event_id, reason, device_id) values (%s,'erreur',%s)", (event_id, uid))
    db.execute("reset role")


def state(db, event_id="e1"):
    return db.execute("select report_count, hidden from events where id=%s", (event_id,)).fetchone()


# M3 + L1 : supprimer son compte efface ses signalements, on ne peut donc plus les cumuler
def test_reports_disappear_with_the_account_and_event_comes_back(db):
    add_event(db, "e1")
    users = [new_user(db) for _ in range(3)]
    for u in users:
        report_as(db, u)
    assert state(db) == (3, True)
    db.execute("delete from auth.users where id=%s", (users[0],))
    assert state(db) == (2, False)


def test_anonymous_session_cannot_report(db):
    add_event(db, "e1")
    u = new_user(db)
    as_role(db, "authenticated", u)
    db.execute("select set_config('request.jwt.claims', %s, false)", (json.dumps({"is_anonymous": True}),))
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("insert into reports (event_id, reason, device_id) values ('e1','erreur',%s)", (u,))
    db.execute("reset role")


# M4 : abonnement aux notifications uniquement chez les vrais services de notification
@pytest.mark.parametrize("endpoint", [
    "https://attacker.example/tarpit",
    "https://fcm.googleapis.com.evil.example/x",
    "https://evil.example/fcm.googleapis.com/x",
])
def test_push_endpoint_refused_outside_known_services(db, endpoint):
    u = new_user(db)
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("insert into profiles (user_id, push_subscription) values (%s, %s)", (u, json.dumps({"endpoint": endpoint})))


@pytest.mark.parametrize("endpoint", [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
])
def test_push_endpoint_accepted_for_known_services(db, endpoint):
    u = new_user(db)
    db.execute("insert into profiles (user_id, push_subscription) values (%s, %s)", (u, json.dumps({"endpoint": endpoint})))


# M2 : un même téléphone ne reçoit que les notifications du compte connecté en dernier
def test_same_device_moves_to_the_last_account(db):
    a, b = new_user(db), new_user(db)
    sub = json.dumps({"endpoint": "https://fcm.googleapis.com/fcm/send/same"})
    db.execute("insert into profiles (user_id) values (%s), (%s)", (a, b))
    as_role(db, "authenticated", a)
    db.execute("update profiles set push_subscription=%s where user_id=%s", (sub, a))
    as_role(db, "authenticated", b)
    db.execute("update profiles set push_subscription=%s where user_id=%s", (sub, b))
    db.execute("reset role")
    rows = dict(db.execute("select user_id::text, push_subscription is not null from profiles").fetchall())
    assert rows == {a: False, b: True}


# M4 : nombre de sorties gardées limité par compte
def test_saved_outings_are_capped(db):
    u = new_user(db)
    for i in range(200):
        db.execute("""insert into saved_events (user_id, event_id, title, starts_at, ends_at)
                      values (%s, %s, 't', now(), now())""", (u, f"e{i}"))
    with pytest.raises(psycopg.errors.RaiseException):
        db.execute("""insert into saved_events (user_id, event_id, title, starts_at, ends_at)
                      values (%s, 'one-too-many', 't', now(), now())""", (u,))
