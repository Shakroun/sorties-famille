"""Sélection du jeudi : une notification par profil abonné (pas d'e-mail).

Usage (GitHub Actions) : python -m notifier.weekly
"""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

PARIS = ZoneInfo("Europe/Paris")
MAX_EVENTS = 8
log = logging.getLogger("notifier")


def weekend_window(now: datetime) -> tuple[datetime, datetime]:
    """Même règle que l'app : samedi 00:00 → dimanche 23:59:59 (Paris), week-end à venir ou en cours."""
    local = now.astimezone(PARIS)
    wd = local.isoweekday()
    offset = -1 if wd == 7 else 6 - wd
    sat = local.date() + timedelta(days=offset)
    sun = sat + timedelta(days=1)
    start = max(datetime.combine(sat, time(0, 0), PARIS).astimezone(timezone.utc), now.astimezone(timezone.utc))
    end = datetime.combine(sun, time(23, 59, 59), PARIS).astimezone(timezone.utc)
    return start, end


def _ages(birth_years, now: datetime) -> list[int]:
    y = now.astimezone(PARIS).year
    return [y - b for b in birth_years or []]


def run_weekly(store, senders, cfg: dict, now: datetime) -> dict:
    stats = {"push": 0, "gone": 0, "skipped": 0, "errors": 0}
    win = weekend_window(now)
    for r in store.recipients():
        sub = r.get("push_subscription")
        if not sub or not str(sub.get("endpoint", "")).startswith("https://"):
            stats["skipped"] += 1
            continue
        try:
            events = store.events_near(r, win, _ages(r.get("birth_years"), now))[:MAX_EVENTS]
            if not events:
                stats["skipped"] += 1
                continue
            n = len(events)
            payload = {
                "title": f"🎈 {n} sortie{'s' if n > 1 else ''} ce week-end à {r['commune']}",
                "body": ", ".join(e["title"] for e in events[:2]) + ("…" if n > 2 else ""),
                "url": f"{cfg['app_url']}/?from=weekly",
            }
            result = senders.push(sub, payload)
            if result == "ok":
                stats["push"] += 1
            elif result == "gone":
                store.clear_push(r["user_id"])
                stats["gone"] += 1
            else:
                stats["errors"] += 1
        except Exception as exc:
            log.error("envoi pour %s impossible : %s", r.get("user_id"), exc)
            stats["errors"] += 1
    return stats


# ---------- Implémentations réelles (Supabase, pywebpush, SendGrid) ----------

class SupabaseStore:
    def __init__(self, client):
        self.c = client

    def recipients(self):
        return self.c.rpc("weekly_recipients", {}).execute().data or []

    def events_near(self, r, win, ages):
        return self.c.rpc("events_near", {
            "lat": r["lat"], "lon": r["lon"], "radius_km": r["radius_km"],
            "date_from": win[0].isoformat(), "date_to": win[1].isoformat(),
            "max_price": r["max_price"], "child_ages": ages, "categories": r.get("categories") or [],
        }).execute().data or []

    def clear_push(self, user_id):
        self.c.table("profiles").update({"push_subscription": None}).eq("user_id", user_id).execute()



class RealSenders:
    def __init__(self, cfg):
        self.cfg = cfg

    def push(self, sub, payload) -> str:
        from pywebpush import WebPushException, webpush
        try:
            webpush(subscription_info=sub, data=json.dumps(payload),
                    vapid_private_key=self.cfg["vapid_private_key"],
                    vapid_claims={"sub": self.cfg["app_url"]})
            return "ok"
        except WebPushException as exc:
            code = getattr(getattr(exc, "response", None), "status_code", None)
            return "gone" if code in (404, 410) else "error"


def main():
    logging.basicConfig(level=logging.INFO)
    from supabase import create_client

    cfg = {
        "app_url": os.environ.get("APP_URL", "https://sortiesenfamille.github.io").rstrip("/"),
        "vapid_private_key": os.environ["VAPID_PRIVATE_KEY"],
    }
    client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    print(json.dumps(run_weekly(SupabaseStore(client), RealSenders(cfg), cfg, datetime.now(timezone.utc))))


if __name__ == "__main__":
    main()
