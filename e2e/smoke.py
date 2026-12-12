"""Test de bout en bout : chaque écran s'affiche sans erreur, utilisateur connecté, données simulées.
Usage : python e2e/smoke.py http://localhost:8771   (site exporté servi avec repli 404.html)
"""
import asyncio, json, sys, time
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8771"
NOW = time.time()
EV = [{"id": "oa:1", "source": "openagenda", "title": "Atelier peinture de Noël", "summary": "Décorations.",
       "starts_at": "2099-12-12T13:00:00Z", "ends_at": "2099-12-12T15:00:00Z", "address": "1 place de la Mairie",
       "commune": "Houilles", "postcode": "78800", "price_min": 0, "is_free": True, "age_min": 4, "age_max": 99,
       "category": "atelier", "organizer": "Médiathèque", "is_municipal": True, "source_url": "javascript:alert(1)",
       "image_url": None, "event_lat": 48.92, "event_lon": 2.18, "distance_km": 2.3}]
SESSION = {"access_token": "x.y.z", "token_type": "bearer", "expires_in": 3600, "expires_at": int(NOW) + 3600,
           "refresh_token": "r", "user": {"id": "u1", "email": "parent@example.com", "aud": "authenticated", "role": "authenticated"}}
PREFS = {"birthYears": [2019], "maxPrice": 15, "radiusKm": 30, "categories": [], "days": [1,2,3,4,5,6,7],
         "schoolHolidays": False, "place": {"label": "Sartrouville", "insee": "78586", "lat": 48.937, "lon": 2.164}}
PAGES = [("/", "Ce week-end près de chez vous"), ("/event/oa:1", "Atelier peinture de Noël"),
         ("/preferences", "Point de recherche"), ("/compte", "Ma sélection du jeudi"),
         ("/mes-sorties", "Aucune sortie"), ("/confidentialite", "Responsable du traitement")]

async def main():
    failures = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        await ctx.add_init_script(f"""
          localStorage.setItem('sb-demo-auth-token', {json.dumps(json.dumps(SESSION))});
          localStorage.setItem('prefs.v1', {json.dumps(json.dumps(PREFS))});
          localStorage.setItem('install.seen', '1');""")
        async def j(route, body, status=200): await route.fulfill(status=status, content_type="application/json", body=json.dumps(body))
        await ctx.route("**/rest/v1/rpc/events_near*", lambda r: j(r, EV))
        await ctx.route("**/rest/v1/events?*", lambda r: j(r, EV[0]))
        await ctx.route("**/rest/v1/saved_events*", lambda r: j(r, []))
        await ctx.route("**/rest/v1/profiles*", lambda r: j(r, None))
        await ctx.route("**/rest/v1/activity*", lambda r: j(r, [], 201))
        await ctx.route("**/rest/v1/rpc/my_profile*", lambda r: j(r, []))
        await ctx.route("**/auth/v1/user*", lambda r: j(r, SESSION["user"]))
        await ctx.route("https://accounts.google.com/**", lambda r: r.abort())
        for path, expected in PAGES:
            pg = await ctx.new_page()
            errors = []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append("CSP: " + m.text) if "Content Security Policy" in m.text and "accounts.google.com" not in m.text else None)
            await pg.goto(BASE + path)
            try:
                await pg.get_by_text(expected).first.wait_for(timeout=8000)
            except Exception:
                failures.append(f"{path}: texte « {expected} » absent")
            if not await pg.evaluate("!!document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')"):
                failures.append(f"{path}: politique de sécurité absente")
            if path == "/event/oa:1" and await pg.get_by_text("Voir sur le site de l'organisateur").count():
                failures.append(f"{path}: lien javascript: affiché")
            real = [e for e in errors if "Minified React error #418" not in e]
            if real:
                failures.append(f"{path}: erreurs {real[:2]}")
            await pg.close()
        await b.close()
    print("OK" if not failures else "ÉCHECS:\n" + "\n".join(failures))
    sys.exit(1 if failures else 0)

if __name__ == "__main__":
    asyncio.run(main())
