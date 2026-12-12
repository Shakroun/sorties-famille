from datetime import datetime, timezone
from pathlib import Path

import requests
import requests_mock as rm

from collector.run import run
from collector.tests.fakes import FakeClient

FIX = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 3, 12, tzinfo=timezone.utc)
CFG = {"openagenda_key": "K", "agendas": ["555"], "datatourisme_csv_url": "https://ex.org/dt.csv", "now": NOW}


def _mock(m, oa_fail=False):
    if oa_fail:
        m.get("https://api.openagenda.com/v2/agendas/555/events", status_code=500)
    else:
        m.get("https://api.openagenda.com/v2/agendas/555/events", text=(FIX / "openagenda_events.json").read_text())
    m.get("https://api.openagenda.com/v2/agendas/555", json={"title": "Ville de Houilles"})
    m.get("https://ex.org/dt.csv", text=(FIX / "datatourisme_sample.csv").read_text())
    m.get("https://api-adresse.data.gouv.fr/search/", json={"features": [{"geometry": {"coordinates": [2.16, 48.94]}}]})


def test_rerun_idempotent_keeps_reports():
    client = FakeClient()
    with rm.Mocker() as m:
        _mock(m)
        first = run(CFG, client, requests.Session())
        rows = client.store["events"]
        assert first["stored"] == len(rows) > 0
        some = next(iter(rows))
        rows[some].update(hidden=True, report_count=3)
        run(CFG, client, requests.Session())
    assert len(client.store["events"]) == len(rows)
    assert rows[some]["hidden"] is True and rows[some]["report_count"] == 3


def test_one_source_failing_does_not_stop_run():
    client = FakeClient()
    with rm.Mocker() as m:
        _mock(m, oa_fail=True)
        stats = run(CFG, client, requests.Session())
    assert stats["errors"] == 1
    assert any(r["source"] == "datatourisme" for r in client.store["events"].values())


def test_rows_have_geom_and_no_protected_fields():
    client = FakeClient()
    with rm.Mocker() as m:
        _mock(m)
        run(CFG, client, requests.Session())
    row = next(iter(client.store["events"].values()))
    assert row["geom"].startswith("SRID=4326;POINT(")
    assert "description_raw" not in row and "image_license_open" not in row


def test_stale_rows_pruned_after_successful_source():
    """Revue n°1 : événement annulé ou remplacé après une première collecte."""
    import json
    client = FakeClient()
    data = json.loads((FIX / "openagenda_events.json").read_text())
    with rm.Mocker() as m:
        _mock(m)
        run(CFG, client, requests.Session())
        assert any(":101:" in k for k in client.store["events"])
        data["events"][0]["status"] = 6  # l'atelier est annulé entre deux collectes
        m.get("https://api.openagenda.com/v2/agendas/555/events", json=data)
        run(CFG, client, requests.Session())
    assert not any(":101:" in k for k in client.store["events"])


def test_failed_source_keeps_its_rows():
    client = FakeClient()
    with rm.Mocker() as m:
        _mock(m)
        run(CFG, client, requests.Session())
        before = {k for k in client.store["events"] if k.startswith("openagenda")}
        _mock(m, oa_fail=True)
        run(CFG, client, requests.Session())
    assert before <= set(client.store["events"])


def test_exit_code_signals_a_failed_collection():
    from collector.run import exit_code
    assert exit_code({"fetched": 0, "kept": 0, "stored": 0, "errors": 3}) == 1
    assert exit_code({"fetched": 10, "kept": 5, "stored": 5, "errors": 1}) == 0
    assert exit_code({"fetched": 0, "kept": 0, "stored": 0, "errors": 0}) == 1


def test_rejected_events_are_never_geocoded():
    """La localisation (lente : une requête par adresse) ne se fait que pour les sorties retenues."""
    csv_text = (FIX / "datatourisme_sample.csv").read_text().strip() + "\n" + \
        "https://data.datatourisme.fr/9,Conseil municipal,X,X,2099-01-10,2099-01-10,Rue A,78500,Nulleville,1,,,https://v.fr,Séance publique\n"
    client = FakeClient()
    with rm.Mocker() as m:
        _mock(m)
        m.get("https://ex.org/dt.csv", text=csv_text)
        run(CFG, client, requests.Session())
        geocoded = [r.qs.get("q", [""])[0] for r in m.request_history if "api-adresse" in r.url]
    assert not any("nulleville" in q for q in geocoded)


def test_rows_carry_booking_columns():
    from collector.store import to_row
    from collector.tests.test_classify import ev
    row = to_row(ev(booking_required=True, booking_url="https://x.fr"))
    assert row["booking_required"] is True and row["booking_url"] == "https://x.fr"


def test_upsert_still_works_before_the_database_knows_booking_columns():
    from collector.store import upsert_events
    from collector.tests.test_classify import ev

    class OldDbTable:
        def __init__(self):
            self.rows = []
        def upsert(self, rows, on_conflict="id"):
            self.pending = rows
            return self
        def execute(self):
            if any("booking_required" in r for r in self.pending):
                raise Exception("{'code': 'PGRST204', 'message': \"Could not find the 'booking_required' column of 'events'\"}")
            self.rows += self.pending

    class OldDb:
        t = OldDbTable()
        def table(self, name):
            return self.t

    db = OldDb()
    assert upsert_events(db, [ev()]) == 1
    assert len(db.t.rows) == 1 and "booking_required" not in db.t.rows[0]


def test_other_database_errors_are_not_mistaken_for_a_missing_migration():
    import pytest
    from collector.store import upsert_events
    from collector.tests.test_classify import ev

    class Strict:
        def table(self, name):
            return self
        def upsert(self, rows, on_conflict="id"):
            return self
        def execute(self):
            raise Exception('new row violates check constraint "events_booking_url_web"')

    with pytest.raises(Exception, match="events_booking_url_web"):
        upsert_events(Strict(), [ev()])
