from datetime import datetime, timezone

from notifier.weekly import run_weekly, weekend_window

NOW = datetime(2026, 12, 3, 7, tzinfo=timezone.utc)  # jeudi


def ev(i):
    return {"id": f"e{i}", "title": f"Atelier {i}", "starts_at": "2026-12-05T09:00:00+00:00",
            "commune": "Houilles", "is_free": True, "price_min": 0}


class FakeStore:
    def __init__(self, recipients, events=8, reports=()):
        self._recipients, self._n, self._reports = recipients, events, list(reports)
        self.cleared, self.calls = [], []

    def recipients(self):
        return self._recipients

    def events_near(self, r, win, ages):
        self.calls.append((r["user_id"], win, ages))
        return [ev(i) for i in range(self._n)]

    def clear_push(self, user_id):
        self.cleared.append(user_id)

    def email_of(self, user_id):
        return f"{user_id}@ex.fr"

    def recent_reports(self, since):
        return self._reports


class Senders:
    def __init__(self, push_result="ok"):
        self.push_result, self.pushes, self.emails = push_result, [], []

    def push(self, sub, payload):
        self.pushes.append(payload)
        return self.push_result

    def email(self, to, subject, html):
        self.emails.append((to, subject, html))


def R(uid="u1", sub=None):
    return {"user_id": uid, "commune": "Houilles", "lat": 48.92, "lon": 2.18, "max_price": 15,
            "radius_km": 30, "categories": [], "days": [6, 7], "push_subscription": sub, "birth_years": [2019]}


CFG = {"app_url": "https://app.example", "owner_email": "owner@ex.fr"}


def test_weekend_window_from_thursday():
    f, t = weekend_window(NOW)
    assert f.isoformat() == "2026-12-04T23:00:00+00:00"
    assert t.isoformat() == "2026-12-06T22:59:59+00:00"


def test_push_used_when_subscription_valid():
    s, out = FakeStore([R(sub={"endpoint": "x"})]), Senders("ok")
    stats = run_weekly(s, out, CFG, NOW)
    assert len(out.pushes) == 1 and out.emails == []
    assert stats["push"] == 1


def test_falls_back_to_email_when_push_gone():
    s, out = FakeStore([R(sub={"endpoint": "x"})]), Senders("gone")
    run_weekly(s, out, CFG, NOW)
    assert s.cleared == ["u1"]
    assert [e[0] for e in out.emails] == ["u1@ex.fr"]


def test_no_send_when_no_events():
    s, out = FakeStore([R()], events=0), Senders()
    run_weekly(s, out, CFG, NOW)
    assert out.emails == [] and out.pushes == []


def test_max_eight_events():
    s, out = FakeStore([R()], events=12), Senders()
    run_weekly(s, out, CFG, NOW)
    assert out.emails[0][2].count("?from=weekly") == 8


def test_email_links_tagged_weekly():
    s, out = FakeStore([R()], events=3), Senders()
    run_weekly(s, out, CFG, NOW)
    to, subject, html = out.emails[0]
    assert "Vos sorties en famille ce week-end à Houilles" in subject
    assert "https://app.example/event/e0?from=weekly" in html
    assert "https://app.example/compte" in html


def test_ages_passed_from_birth_years():
    s, out = FakeStore([R()]), Senders()
    run_weekly(s, out, CFG, NOW)
    assert s.calls[0][2] == [7]


def test_owner_digest_only_when_reports():
    s, out = FakeStore([], reports=[]), Senders()
    run_weekly(s, out, CFG, NOW)
    assert out.emails == []
    s = FakeStore([], reports=[{"title": "Atelier", "commune": "Houilles", "reason": "annule", "hidden": True}])
    run_weekly(s, out, CFG, NOW)
    assert out.emails[0][0] == "owner@ex.fr" and "Atelier" in out.emails[0][2]
