"""Les notifications ne partent que vers les vrais services, avec un délai maximum et sans redirection."""
import pytest

from notifier import pushsafe
from notifier.reminders import run_reminders
from notifier.tests.test_reminders import CFG, NOW, Senders, Store, row


@pytest.mark.parametrize("url", [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
])
def test_known_push_services_allowed(url):
    assert pushsafe.is_allowed_endpoint(url)


@pytest.mark.parametrize("url", [
    None, "", "http://fcm.googleapis.com/x", "https://attacker.example/tarpit",
    "https://fcm.googleapis.com.evil.example/x", "https://evil.example/fcm.googleapis.com/x",
    "https://user@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x",
])
def test_other_addresses_refused(url):
    assert not pushsafe.is_allowed_endpoint(url)


def test_reminder_to_unknown_service_is_never_sent():
    r = row()
    r["push_subscription"] = {"endpoint": "https://attacker.example/tarpit"}
    out = Senders()
    run_reminders(Store([r]), out, CFG, NOW)
    assert out.pushes == []


def test_send_uses_timeout_and_refuses_redirects(monkeypatch):
    seen = {}

    def fake_webpush(**kw):
        seen.update(kw)

    monkeypatch.setattr(pushsafe, "_webpush", lambda: fake_webpush)
    pushsafe.send({"endpoint": "https://fcm.googleapis.com/fcm/send/x"}, {"title": "t"}, "key", "https://app")
    assert seen["timeout"] == 10
    assert seen["requests_session"].max_redirects == 0


def test_send_refuses_unknown_service_without_calling_network(monkeypatch):
    monkeypatch.setattr(pushsafe, "_webpush", lambda: pytest.fail("network called"))
    with pytest.raises(ValueError):
        pushsafe.send({"endpoint": "https://attacker.example/x"}, {}, "key", "https://app")
