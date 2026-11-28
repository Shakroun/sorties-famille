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


def test_dedupe_uses_paris_day():
    late = ev("1", "openagenda", "Conte", start=datetime(2026, 12, 7, 22, 30, tzinfo=timezone.utc))
    morning = ev("2", "openagenda", "Conte", start=datetime(2026, 12, 7, 9, tzinfo=timezone.utc))
    assert dedupe_key(late) == dedupe_key(morning)
    nextday = ev("3", "openagenda", "Conte", start=datetime(2026, 12, 7, 23, 30, tzinfo=timezone.utc))
    assert dedupe_key(nextday) != dedupe_key(morning)
