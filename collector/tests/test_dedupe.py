from datetime import datetime, timedelta, timezone

from collector.dedupe import dedupe_key, merge
from collector.models import Event

T = datetime(2026, 12, 6, 9, tzinfo=timezone.utc)


def ev(id, source, title, start=T, commune="Houilles", **kw):
    return Event(id=id, source=source, source_id=id, title=title, starts_at=start,
                 ends_at=start + timedelta(hours=2), source_url="https://ex.org", commune=commune,
                 lat=48.9, lon=2.1, **kw)


def test_same_workshop_two_sources_merged():
    a = ev("oa", "openagenda", "Atelier Noël enfants")
    b = ev("dt", "datatourisme", "atelier noel enfants", image_url="https://img/x.jpg", postcode="78800")
    out = merge([b, a])
    assert len(out) == 1
    assert out[0].source == "openagenda"
    assert out[0].image_url == "https://img/x.jpg" and out[0].postcode == "78800"


def test_dedupe_uses_paris_local_time():
    a = ev("1", "openagenda", "Conte", start=datetime(2026, 12, 7, 22, 30, tzinfo=timezone.utc))
    b = ev("2", "datatourisme", "conte", start=datetime(2026, 12, 7, 22, 30, tzinfo=timezone.utc))
    assert dedupe_key(a) == dedupe_key(b)
    nextday = ev("3", "openagenda", "Conte", start=datetime(2026, 12, 7, 23, 30, tzinfo=timezone.utc))
    assert dedupe_key(nextday) != dedupe_key(a)


def test_day_only_source_matches_timed_source_same_day():
    """DATAtourisme ne donne souvent que la date (00:00) : on la rapproche quand même de la séance OpenAgenda."""
    timed = ev("1", "openagenda", "Marché de Noël", start=datetime(2026, 12, 12, 9, tzinfo=timezone.utc))
    allday = ev("2", "datatourisme", "Marché de Noël", start=datetime(2026, 12, 11, 23, tzinfo=timezone.utc))
    assert len(merge([timed, allday])) == 1


def test_two_sessions_same_day_are_kept_apart():
    morning = ev("1", "openagenda", "Conte", start=datetime(2026, 12, 6, 9, tzinfo=timezone.utc))
    afternoon = ev("2", "openagenda", "Conte", start=datetime(2026, 12, 6, 14, tzinfo=timezone.utc))
    assert len(merge([morning, afternoon])) == 2


def test_booking_required_kept_when_any_source_says_so():
    a = ev("a", "openagenda", "Atelier conte")
    b = ev("b", "datatourisme", "Atelier conte", booking_required=True)
    [m] = merge([a, b])
    assert m.booking_required is True
