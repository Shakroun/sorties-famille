from datetime import datetime, timedelta, timezone

from notifier.reminders import run_reminders

NOW = datetime(2026, 12, 12, 10, tzinfo=timezone.utc)
CFG = {"app_url": "https://app.example"}


class Store:
    def __init__(self, rows):
        self.rows, self.marked, self.cleared = rows, [], []

    def due(self, now):
        return self.rows

    def mark(self, saved_id):
        self.marked.append(saved_id)

    def clear_push(self, user_id):
        self.cleared.append(user_id)


class Senders:
    def __init__(self, result="ok"):
        self.result, self.pushes = result, []

    def push(self, sub, payload):
        self.pushes.append(payload)
        return self.result


def row(i=1, minutes=110):
    return {"id": i, "user_id": "u1", "event_id": "oa:1", "title": "Atelier peinture",
            "starts_at": (NOW + timedelta(minutes=minutes)).isoformat(), "commune": "Houilles",
            "push_subscription": {"endpoint": "x"}}


def test_reminder_sent_with_paris_time_and_marked_once():
    s, out = Store([row()]), Senders()
    stats = run_reminders(s, out, CFG, NOW)
    p = out.pushes[0]
    assert p["title"] == "⏰ Dans 2 heures : Atelier peinture"
    assert p["body"] == "Aujourd'hui à 12h50, Houilles"
    assert p["url"] == "https://app.example/event/oa%3A1"
    assert s.marked == [1] and stats["sent"] == 1


def test_gone_subscription_cleared_but_reminder_marked():
    s, out = Store([row()]), Senders("gone")
    run_reminders(s, out, CFG, NOW)
    assert s.cleared == ["u1"] and s.marked == [1]


def test_error_does_not_mark_so_it_retries_next_run():
    s, out = Store([row()]), Senders("error")
    stats = run_reminders(s, out, CFG, NOW)
    assert s.marked == [] and stats["errors"] == 1
