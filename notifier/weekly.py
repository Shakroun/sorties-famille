"""Sélection du jeudi : notification web si possible, sinon e-mail ; récap des signalements au porteur.

Usage (GitHub Actions) : python -m notifier.weekly
"""
from __future__ import annotations

import html
import json
import logging
import os
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

PARIS = ZoneInfo("Europe/Paris")
MAX_EVENTS = 8
log = logging.getLogger("notifier")
DAYS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."]
MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]


def weekend_window(now: datetime) -> tuple[datetime, datetime]:
    """Même règle que l'app : samedi 00:00 → dimanche 23:59:59 (Paris), week-end à venir ou en cours."""
    local = now.astimezone(PARIS)
    wd = local.isoweekday()
    offset = -1 if wd == 7 else 6 - wd
    sat = local.date() + timedelta(days=offset)
    sun = sat + timedelta(days=1)
    start = datetime.combine(sat, time(0, 0), PARIS).astimezone(timezone.utc)
    end = datetime.combine(sun, time(23, 59, 59), PARIS).astimezone(timezone.utc)
    return start, end


def _ages(birth_years, now: datetime) -> list[int]:
    y = now.astimezone(PARIS).year
    return [y - b for b in birth_years or []]


def _day(iso: str) -> str:
    d = datetime.fromisoformat(iso).astimezone(PARIS)
    return f"{DAYS[d.isoweekday() - 1]} {d.day} {MONTHS[d.month - 1]}"


def _price(e: dict) -> str:
    if e.get("is_free"):
        return "Gratuit"
    if e.get("price_min") is None:
        return "Prix non précisé"
    return f"{e['price_min']:g} €".replace(".", ",")


def build_email(events: list[dict], commune: str, app_url: str) -> tuple[str, str]:
    subject = f"🎈 Vos sorties en famille ce week-end à {commune}"
    items = "".join(
        f'<li style="margin-bottom:12px"><a href="{app_url}/event/{html.escape(e["id"])}?from=weekly">'
        f'<b>{html.escape(e["title"])}</b></a><br>{_day(e["starts_at"])} · {html.escape(e.get("commune") or "")}'
        f" · {_price(e)}</li>"
        for e in events
    )
    body = (
        f"<p>Bonjour,</p><p>Voici les sorties repérées pour ce week-end près de {html.escape(commune)} :</p>"
        f"<ul>{items}</ul>"
        f'<p style="color:#888;font-size:12px">Pour ne plus recevoir ce message : '
        f'<a href="{app_url}/compte">Mon compte</a>.</p>'
    )
    return subject, body


def build_digest(reports: list[dict]) -> str:
    rows = "".join(
        f"<li>{html.escape(r.get('title') or '?')} ({html.escape(r.get('commune') or '')}) : "
        f"{html.escape(r.get('reason') or '')}{' · masqué' if r.get('hidden') else ''}</li>"
        for r in reports
    )
    return f"<p>Signalements des 7 derniers jours :</p><ul>{rows}</ul>"


def run_weekly(store, senders, cfg: dict, now: datetime) -> dict:
    stats = {"push": 0, "email": 0, "skipped": 0, "errors": 0}
    win = weekend_window(now)
    for r in store.recipients():
        try:
            events = store.events_near(r, win, _ages(r.get("birth_years"), now))[:MAX_EVENTS]
            if not events:
                stats["skipped"] += 1
                continue
            sub = r.get("push_subscription")
            if sub:
                payload = {"title": f"{len(events)} sorties ce week-end à {r['commune']}",
                           "body": events[0]["title"], "url": f"{cfg['app_url']}/?from=weekly"}
                result = senders.push(sub, payload)
                if result == "ok":
                    stats["push"] += 1
                    continue
                if result == "gone":
                    store.clear_push(r["user_id"])
            to = store.email_of(r["user_id"])
            if to:
                subject, body = build_email(events, r["commune"], cfg["app_url"])
                senders.email(to, subject, body)
                stats["email"] += 1
        except Exception as exc:
            log.error("envoi pour %s impossible : %s", r.get("user_id"), exc)
            stats["errors"] += 1

    reports = store.recent_reports(now - timedelta(days=7))
    if reports and cfg.get("owner_email"):
        senders.email(cfg["owner_email"], f"Signalements de la semaine ({len(reports)})", build_digest(reports))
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

    def email_of(self, user_id):
        res = self.c.auth.admin.get_user_by_id(user_id)
        return getattr(getattr(res, "user", None), "email", None)

    def recent_reports(self, since):
        data = (self.c.table("reports").select("reason,created_at,events(title,commune,hidden)")
                .gte("created_at", since.isoformat()).execute().data) or []
        return [{"reason": d["reason"], **(d.get("events") or {})} for d in data]


class RealSenders:
    def __init__(self, cfg):
        self.cfg = cfg

    def push(self, sub, payload) -> str:
        from pywebpush import WebPushException, webpush
        try:
            webpush(subscription_info=sub, data=json.dumps(payload),
                    vapid_private_key=self.cfg["vapid_private_key"],
                    vapid_claims={"sub": f"mailto:{self.cfg['owner_email']}"})
            return "ok"
        except WebPushException as exc:
            code = getattr(getattr(exc, "response", None), "status_code", None)
            return "gone" if code in (404, 410) else "error"

    def email(self, to, subject, html_body):
        from sendgrid import SendGridAPIClient
        from sendgrid.helpers.mail import Mail
        SendGridAPIClient(self.cfg["sendgrid_api_key"]).send(
            Mail(from_email=self.cfg["email_from"], to_emails=to, subject=subject, html_content=html_body))


def main():
    logging.basicConfig(level=logging.INFO)
    from supabase import create_client

    cfg = {
        "app_url": os.environ["APP_URL"].rstrip("/"),
        "owner_email": os.environ.get("OWNER_EMAIL"),
        "email_from": os.environ["EMAIL_FROM"],
        "sendgrid_api_key": os.environ["SENDGRID_API_KEY"],
        "vapid_private_key": os.environ.get("VAPID_PRIVATE_KEY"),
    }
    client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    print(json.dumps(run_weekly(SupabaseStore(client), RealSenders(cfg), cfg, datetime.now(timezone.utc))))


if __name__ == "__main__":
    main()
