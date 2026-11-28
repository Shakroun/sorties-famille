import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_env_example_has_no_values():
    lines = [l.strip() for l in (ROOT / ".env.example").read_text().splitlines() if l.strip()]
    assert lines, ".env.example est vide"
    for line in lines:
        assert re.fullmatch(r"[A-Z_]+=", line), f"valeur interdite : {line}"
