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
        self.push_result, self.pushes = push_result, []

    def push(self, sub, payload):
        self.pushes.append(payload)
        return self.push_result


def R(uid="u1", sub={"endpoint": "https://fcm.googleapis.com/fcm/send/x"}):
    return {"user_id": uid, "commune": "Houilles", "lat": 48.92, "lon": 2.18, "max_price": 15,
            "radius_km": 30, "categories": [], "days": [6, 7], "push_subscription": sub, "birth_years": [2019]}


CFG = {"app_url": "https://app.example"}


def test_weekend_window_from_thursday():
    f, t = weekend_window(NOW)
    assert f.isoformat() == "2026-12-04T23:00:00+00:00"
    assert t.isoformat() == "2026-12-06T22:59:59+00:00"


def test_push_used_when_subscription_valid():
    s, out = FakeStore([R()]), Senders("ok")
    stats = run_weekly(s, out, CFG, NOW)
    assert len(out.pushes) == 1 and stats["push"] == 1


def test_gone_subscription_is_cleared_and_no_email_is_sent():
    s, out = FakeStore([R()]), Senders("gone")
    stats = run_weekly(s, out, CFG, NOW)
    assert s.cleared == ["u1"]
    assert not hasattr(out, "emails") and stats["gone"] == 1


def test_profiles_without_push_are_skipped():
    s, out = FakeStore([R(sub=None)]), Senders()
    stats = run_weekly(s, out, CFG, NOW)
    assert out.pushes == [] and stats["skipped"] == 1


def test_no_send_when_no_events():
    s, out = FakeStore([R()], events=0), Senders()
    run_weekly(s, out, CFG, NOW)
    assert out.pushes == []


def test_push_payload_counts_events_and_opens_weekly_link():
    s, out = FakeStore([R()], events=12), Senders()
    run_weekly(s, out, CFG, NOW)
    p = out.pushes[0]
    assert p["title"] == "🎈 8 sorties ce week-end à Houilles"
    assert p["body"].startswith("Atelier 0")
    assert p["url"] == "https://app.example/?from=weekly"


def test_ages_passed_from_birth_years():
    s, out = FakeStore([R()]), Senders()
    run_weekly(s, out, CFG, NOW)
    assert s.calls[0][2] == [7]


def test_weekend_window_on_sunday_starts_now():
    sunday = datetime(2026, 12, 6, 14, tzinfo=timezone.utc)
    f, t = weekend_window(sunday)
    assert f == sunday and t.isoformat() == "2026-12-06T22:59:59+00:00"


def test_non_https_push_endpoint_is_never_called():
    s, out = FakeStore([R(sub={"endpoint": "http://10.0.0.1/x"})]), Senders()
    stats = run_weekly(s, out, CFG, NOW)
    assert out.pushes == [] and stats["skipped"] == 1


def test_one_failing_send_does_not_stop_the_others():
    class Flaky(Senders):
        def push(self, sub, payload):
            if sub["endpoint"].endswith("/slow"):
                raise TimeoutError("trop lent")
            return super().push(sub, payload)

    s = FakeStore([R("u1", {"endpoint": "https://fcm.googleapis.com/fcm/send/slow"}), R("u2")])
    out = Flaky("ok")
    stats = run_weekly(s, out, CFG, NOW)
    assert len(out.pushes) == 1 and stats["push"] == 1


def test_unknown_push_service_is_never_called():
    s, out = FakeStore([R(sub={"endpoint": "https://attacker.example/tarpit"})]), Senders()
    stats = run_weekly(s, out, CFG, NOW)
    assert out.pushes == [] and stats["skipped"] == 1
