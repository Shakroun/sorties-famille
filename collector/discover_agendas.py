"""Outil manuel : repère des agendas OpenAgenda municipaux et les écrit dans config/openagenda_agendas.txt.

Usage : OPENAGENDA_KEY=... python -m collector.discover_agendas
Relisez ensuite le fichier : supprimez les lignes hors sujet, gardez le format `uid<TAB>titre`.
"""
from __future__ import annotations

import os
from pathlib import Path

import requests

TERMS = ("mairie", "ville de", "médiathèque", "bibliothèque", "culture")
OUT = Path(__file__).parent / "config" / "openagenda_agendas.txt"


def discover(key: str, session=None, pages: int = 5) -> dict[str, str]:
    session = session or requests.Session()
    found: dict[str, str] = {}
    for term in TERMS:
        after = None
        for _ in range(pages):
            params = {"key": key, "search": term, "size": 100}
            if after:
                params["after[]"] = after
            data = session.get("https://api.openagenda.com/v2/agendas", params=params, timeout=30).json()
            for a in data.get("agendas") or []:
                found[str(a["uid"])] = (a.get("title") or "").replace("\t", " ")
            after = data.get("after")
            if not after:
                break
    return found


def main():
    found = discover(os.environ["OPENAGENDA_KEY"])
    existing = load_uids()
    lines = OUT.read_text().splitlines() if OUT.exists() else []
    lines += [f"{uid}\t{title}" for uid, title in sorted(found.items()) if uid not in existing]
    OUT.write_text("\n".join(lines) + "\n")
    print(f"{len(found)} agendas trouvés, fichier : {OUT}")


def load_uids(path: Path = OUT) -> list[str]:
    if not path.exists():
        return []
    return [l.split("\t")[0].strip() for l in path.read_text().splitlines()
            if l.strip() and not l.startswith("#")]


if __name__ == "__main__":
    main()
