"""Les tâches automatiques ont une durée maximale, ne se chevauchent pas et n'ont que les droits nécessaires."""
from pathlib import Path

import pytest
import yaml

WF = Path(__file__).resolve().parents[1] / ".github/workflows"


def load(name):
    return yaml.safe_load((WF / name).read_text())


@pytest.mark.parametrize("name", ["rappels.yml", "weekly.yml", "collect.yml"])
def test_jobs_have_time_limit_and_no_overlap(name):
    wf = load(name)
    assert wf.get("concurrency", {}).get("group")
    for job in wf["jobs"].values():
        assert 0 < job.get("timeout-minutes", 0) <= 60


@pytest.mark.parametrize("name", ["rappels.yml", "weekly.yml"])
def test_notification_jobs_have_read_only_rights(name):
    assert load(name).get("permissions") == {"contents": "read"}
