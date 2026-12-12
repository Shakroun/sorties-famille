"""Collecte complète : sources → classement → doublons → Supabase.

Usage (GitHub Actions) : python -m collector.run
"""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone

import requests

from collector.classify import classify
from collector.dedupe import merge
from collector.geocode import fill_coords
from collector.discover_agendas import load_uids
from collector.sources.datatourisme import fetch_datatourisme, resolve_csv_url
from collector.sources.openagenda import fetch_openagenda
from collector.store import prune_stale, upsert_events

log = logging.getLogger("collector")


def run(cfg: dict, client, session) -> dict:
    now = cfg.get("now") or datetime.now(timezone.utc)
    seen_at = datetime.now(timezone.utc)
    succeeded: list[tuple[str, str]] = []  # (source, préfixe de source_id) collectés sans erreur
    geocache: dict = {}
    stats = {"fetched": 0, "kept": 0, "stored": 0, "errors": 0}
    kept = []

    for uid in cfg.get("agendas") or []:
        try:
            events, title = fetch_openagenda(uid, cfg["openagenda_key"], session, now=now, geocache=geocache, geocode=False)
        except Exception as exc:
            log.error("OpenAgenda %s : %s", uid, exc)
            stats["errors"] += 1
            continue
        stats["fetched"] += len(events)
        kept += [c for c in (classify(e, title) for e in events) if c]
        succeeded.append(("openagenda", f"{uid}:"))

    if cfg.get("datatourisme_csv_url") is not False:
        try:
            url = cfg.get("datatourisme_csv_url") or resolve_csv_url(session)
            if not url:
                raise RuntimeError("export CSV des événements introuvable sur data.gouv.fr")
            log.info("DATAtourisme : %s", url)
            events = fetch_datatourisme(url, session, now=now, geocache=geocache, geocode=False)
            stats["fetched"] += len(events)
            kept += [c for c in (classify(e) for e in events) if c]
            succeeded.append(("datatourisme", ""))
        except Exception as exc:
            log.error("DATAtourisme : %s", exc)
            stats["errors"] += 1

    # On ne localise qu'après le tri : les sorties écartées ne coûtent aucune requête.
    kept = fill_coords(kept, session, geocache)
    merged = merge(kept)
    stats["kept"] = len(merged)
    stats["stored"] = upsert_events(client, merged, seen_at)
    for source, prefix in succeeded:
        prune_stale(client, source, prefix, seen_at, now)
    return stats


def exit_code(stats: dict) -> int:
    """Échec si rien n'a été enregistré : GitHub affiche alors une croix rouge et prévient le porteur."""
    return 0 if stats.get("stored", 0) > 0 else 1


def main():
    logging.basicConfig(level=logging.INFO)
    from supabase import create_client

    client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    cfg = {
        "openagenda_key": os.environ.get("OPENAGENDA_KEY", ""),
        "agendas": load_uids() if os.environ.get("OPENAGENDA_KEY") else [],
        "datatourisme_csv_url": os.environ.get("DATATOURISME_CSV_URL") or None,
    }
    stats = run(cfg, client, requests.Session())
    print(json.dumps(stats))
    raise SystemExit(exit_code(stats))


if __name__ == "__main__":
    main()
