"""Rappel « Dans 2 heures » pour les sorties gardées. Lancé toutes les 15 minutes.

Usage (GitHub Actions) : python -m notifier.reminders
"""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone
from urllib.parse import quote
from zoneinfo import ZoneInfo

PARIS = ZoneInfo("Europe/Paris")
log = logging.getLogger("reminders")


def run_reminders(store, senders, cfg: dict, now: datetime) -> dict:
    stats = {"sent": 0, "gone": 0, "errors": 0}
    for r in store.due(now):
        start = datetime.fromisoformat(r["starts_at"]).astimezone(PARIS)
        payload = {
            "title": f"⏰ Dans 2 heures : {r['title']}",
            "body": f"Aujourd'hui à {start:%H}h{start:%M}" + (f", {r['commune']}" if r.get("commune") else ""),
            "url": f"{cfg['app_url']}/event/{quote(r['event_id'], safe='')}",
        }
        try:
            result = senders.push(r["push_subscription"], payload)
        except Exception as exc:
            log.error("rappel %s : %s", r["id"], exc)
            result = "error"
        if result == "ok":
            store.mark(r["id"]); stats["sent"] += 1
        elif result == "gone":
            store.clear_push(r["user_id"]); store.mark(r["id"]); stats["gone"] += 1
        else:
            stats["errors"] += 1
    return stats


class SupabaseReminderStore:
    def __init__(self, client):
        self.c = client

    def due(self, now):
        return self.c.rpc("due_reminders", {"at": now.isoformat()}).execute().data or []

    def mark(self, saved_id):
        self.c.rpc("mark_reminded", {"saved_id": saved_id}).execute()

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
