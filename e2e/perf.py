"""Mesure : temps avant l'affichage des sorties, en 4G simulée (1,6 Mb/s, 150 ms), 1re visite et visite suivante."""
import asyncio, json, sys, time
from playwright.async_api import async_playwright
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from smoke import EV, SESSION, PREFS  # noqa: E402

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8771"

async def visit(ctx, label):
    pg = await ctx.new_page()
    cdp = await ctx.new_cdp_session(pg)
    await cdp.send("Network.enable")
    await cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 1.6e6 / 8, "uploadThroughput": 750e3 / 8})
    t0 = time.perf_counter()
    await pg.goto(BASE + "/")
    await pg.get_by_text("Atelier peinture de Noël").first.wait_for(timeout=60000)
    dt = time.perf_counter() - t0
    size = await pg.evaluate("performance.getEntriesByType('resource').reduce((s, r) => s + (r.transferSize || 0), 0) + (performance.getEntriesByType('navigation')[0]?.transferSize || 0)")
    print(f"{label}: sorties affichées en {dt:.2f} s, {size/1024:.0f} Ko téléchargés")
    await pg.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        await ctx.add_init_script(f"""
          localStorage.setItem('sb-demo-auth-token', {json.dumps(json.dumps(SESSION))});
          localStorage.setItem('prefs.v1', {json.dumps(json.dumps(PREFS))});
          localStorage.setItem('install.seen', '1');""")
        async def j(route, body, status=200, delay=0.3):
            await asyncio.sleep(delay)
            await route.fulfill(status=status, content_type="application/json", body=json.dumps(body))
        await ctx.route("**/rest/v1/rpc/events_near*", lambda r: j(r, EV * 40))
        await ctx.route("**/rest/v1/saved_events*", lambda r: j(r, []))
        await ctx.route("**/rest/v1/activity*", lambda r: j(r, [], 201))
        await ctx.route("**/auth/v1/user*", lambda r: j(r, SESSION["user"]))
        await visit(ctx, "1re visite")
        await visit(ctx, "Visite suivante")
        await b.close()

asyncio.run(main())
