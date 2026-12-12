"""Nouveautés de décembre, dans un vrai navigateur : carte, recherche, Gratuit, réservation, partage, hors connexion…
Usage : python e2e/features.py http://localhost:8771
"""
import asyncio, json, sys
from playwright.async_api import async_playwright
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from smoke import EV, PREFS, SESSION  # noqa: E402

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8771"
XSS = '<img src=x onerror="window.__xss=1">Piège'
EVS = EV + [
    {**EV[0], "id": "oa:2", "title": "Balade à poney", "is_free": False, "price_min": 6, "category": "nature",
     "booking_required": True, "booking_url": "https://billetterie.example/poney", "likes": 9,
     "event_lat": 48.95, "event_lon": 2.2, "source_url": "https://ex.org/poney"},
    {**EV[0], "id": "oa:3", "title": XSS, "event_lat": 48.92, "event_lon": 2.18, "category": "culture"},
]
failures = []


def check(cond, msg):
    if not cond:
        failures.append(msg)


async def setup(p):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={"width": 390, "height": 844})
    await ctx.add_init_script(f"""
      localStorage.setItem('sb-demo-auth-token', {json.dumps(json.dumps(SESSION))});
      localStorage.setItem('prefs.v1', {json.dumps(json.dumps(PREFS))});
      localStorage.setItem('install.seen', '1');
      localStorage.setItem('tour.seen', '1');""")
    async def j(route, body, status=200): await route.fulfill(status=status, content_type="application/json", body=json.dumps(body))
    await ctx.route("**/rest/v1/rpc/events_near*", lambda r: j(r, EVS))
    await ctx.route("**/rest/v1/rpc/event_likes*", lambda r: j(r, [{"id": "oa:2", "likes": 9}]))
    await ctx.route("**/rest/v1/events?*", lambda r: j(r, EVS[1]))
    await ctx.route("**/rest/v1/saved_events*", lambda r: j(r, []))
    await ctx.route("**/rest/v1/profiles*", lambda r: j(r, None))
    await ctx.route("**/rest/v1/activity*", lambda r: j(r, [], 201))
    await ctx.route("**/rest/v1/rpc/my_profile*", lambda r: j(r, []))
    await ctx.route("**/auth/v1/user*", lambda r: j(r, SESSION["user"]))
    await ctx.route("https://accounts.google.com/**", lambda r: r.abort())
    await ctx.route("https://tile.openstreetmap.org/**", lambda r: r.abort())
    return b, ctx


async def watch(pg):
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append("CSP: " + m.text) if "Content Security Policy" in m.text and "accounts.google.com" not in m.text else None)
    return errors


async def test_home_and_map(ctx):
    pg = await ctx.new_page()
    errors = await watch(pg)
    await pg.goto(BASE + "/")
    await pg.get_by_text("Balade à poney").first.wait_for(timeout=10000)
    check(await pg.get_by_text("📝 Sur réservation").count() > 0, "carte : « Sur réservation » absent")
    check(await pg.get_by_text("😊 9 familles ont aimé").count() > 0, "carte : avis des familles absent")
    await pg.get_by_placeholder("Rechercher : Noël, poney, conte…").fill("poney")
    await pg.wait_for_timeout(300)
    check(await pg.get_by_text("Atelier peinture de Noël").count() == 0, "recherche : ne filtre pas")
    await pg.get_by_placeholder("Rechercher : Noël, poney, conte…").fill("")
    await pg.get_by_text("🆓 Gratuit").click()
    await pg.wait_for_timeout(300)
    check(await pg.get_by_text("Balade à poney").count() == 0, "Gratuit : la sortie payante reste affichée")
    await pg.get_by_text("🆓 Gratuit").click()
    await pg.get_by_text("Aujourd'hui", exact=True).click()
    await pg.get_by_text("Aujourd'hui près de chez vous").wait_for(timeout=5000)
    await pg.get_by_text("Ce week-end", exact=True).click()
    await pg.get_by_text("🗺️ Carte").click()
    await pg.wait_for_selector(".leaflet-container", timeout=10000)
    await pg.wait_for_timeout(500)
    pins = await pg.locator("path.leaflet-interactive").count()
    check(pins == 3, f"carte : {pins} épingles au lieu de 3 (2 lieux + domicile)")
    await pg.screenshot(path="/tmp/carte.png")
    # Épingle partagée par deux sorties (même lieu) : la bulle liste les deux, sans exécuter de HTML piégé.
    for i in range(pins):
        await pg.locator("path.leaflet-interactive").nth(i).click(force=True)
        await pg.wait_for_timeout(200)
        if await pg.locator(".sef-pop-item").count() == 2:
            break
    check(await pg.locator(".sef-pop-item").count() == 2, "carte : la bulle du lieu partagé ne liste pas 2 sorties")
    check(await pg.evaluate("!window.__xss"), "carte : HTML piégé exécuté dans la bulle")
    check(await pg.get_by_text("Piège", exact=False).count() > 0, "carte : titre piégé non affiché comme texte")
    await pg.screenshot(path="/tmp/carte-bulle.png")
    await pg.locator(".sef-pop-item").first.click()
    await pg.wait_for_url("**/event/**", timeout=5000)
    real = [e for e in errors if "Minified React error #418" not in e]
    check(not real, f"accueil/carte : erreurs {real[:2]}")
    await pg.close()


async def main():
    async with async_playwright() as p:
        b, ctx = await setup(p)
        for t in TESTS:
            try:
                await t(ctx)
            except Exception as exc:
                failures.append(f"{t.__name__}: {exc}"[:300])
        await b.close()
    print("OK" if not failures else "ÉCHECS:\n" + "\n".join(failures))
    sys.exit(1 if failures else 0)

TESTS = [test_home_and_map]

if __name__ == "__main__":
    asyncio.run(main())
