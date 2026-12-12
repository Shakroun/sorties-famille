"""Rappels des sorties gardées (30 min, 1 h, 2 h, 3 h avant, ou la veille à 19 h). Lancé toutes les 15 minutes.

Usage (GitHub Actions) : python -m notifier.reminders
"""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone
from urllib.parse import quote
from zoneinfo import ZoneInfo

from notifier.pushsafe import is_allowed_endpoint

PARIS = ZoneInfo("Europe/Paris")
log = logging.getLogger("reminders")
LABELS = {"30m": "Dans 30 minutes", "1h": "Dans 1 heure", "2h": "Dans 2 heures", "3h": "Dans 3 heures"}


def run_reminders(store, senders, cfg: dict, now: datetime) -> dict:
    stats = {"sent": 0, "gone": 0, "errors": 0}
    for r in store.due(now):
        start = datetime.fromisoformat(r["starts_at"]).astimezone(PARIS)
        code = r.get("code", "2h")
        place = f", {r['commune']}" if r.get("commune") else ""
        if code == "veille":
            title, body = f"🌙 Demain : {r['title']}", f"Demain à {start:%H}h{start:%M}{place}"
        else:
            title, body = f"⏰ {LABELS.get(code, 'Bientôt')} : {r['title']}", f"Aujourd'hui à {start:%H}h{start:%M}{place}"
        payload = {"title": title, "body": body, "url": f"{cfg['app_url']}/event/{quote(r['event_id'], safe='')}"}
        if not is_allowed_endpoint((r.get("push_subscription") or {}).get("endpoint")):
            stats["errors"] += 1
            continue
        try:
            result = senders.push(r["push_subscription"], payload)
        except Exception as exc:
            log.error("rappel %s : %s", r["id"], exc)
            result = "error"
        if result == "ok":
            store.mark(r["id"], code); stats["sent"] += 1
        elif result == "gone":
            store.clear_push(r["user_id"]); store.mark(r["id"], code); stats["gone"] += 1
        else:
            stats["errors"] += 1
    return stats


class SupabaseReminderStore:
    def __init__(self, client):
        self.c = client

    def due(self, now):
        return self.c.rpc("due_reminders", {"at": now.isoformat()}).execute().data or []

    def mark(self, saved_id, code):
        self.c.rpc("mark_reminded", {"saved_id": saved_id, "code": code}).execute()

    def clear_push(self, user_id):
        self.c.table("profiles").update({"push_subscription": None}).eq("user_id", user_id).execute()


def main():
    logging.basicConfig(level=logging.INFO)
    from supabase import create_client

    from notifier.weekly import RealSenders

    cfg = {
        "app_url": os.environ.get("APP_URL", "https://sortiesenfamille.github.io").rstrip("/"),
        "vapid_private_key": os.environ["VAPID_PRIVATE_KEY"],
    }
    client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    print(json.dumps(run_reminders(SupabaseReminderStore(client), RealSenders(cfg), cfg, datetime.now(timezone.utc))))


if __name__ == "__main__":
    main()
