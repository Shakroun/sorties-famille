"""Hors connexion : après une première visite, l'appli doit se rouvrir et montrer la dernière liste connue."""
import asyncio, json, sys
from playwright.async_api import async_playwright
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from smoke import EV, SESSION, PREFS  # noqa: E402

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8772"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(service_workers="allow")
        await ctx.add_init_script(f"""
          if (!localStorage.getItem('prefs.v1')) {{
            localStorage.setItem('sb-demo-auth-token', {json.dumps(json.dumps(SESSION))});
            localStorage.setItem('prefs.v1', {json.dumps(json.dumps(PREFS))});
            localStorage.setItem('install.seen', '1');
          }}""")
        # Données simulées au niveau du navigateur (fetch), sans intercepter le réseau : le cache HTTP et le SW restent actifs.
        await ctx.add_init_script("""
          const EV = %s, USER = %s;
          const realFetch = window.fetch.bind(window);
          window.fetch = (input, init) => {
            const url = typeof input === 'string' ? input : input.url;
            if (url.includes('supabase.co')) {
              if (!navigator.onLine) return Promise.reject(new TypeError('offline'));
              const body = url.includes('events_near') ? EV : url.includes('/auth/v1/user') ? USER : [];
              return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
            }
            return realFetch(input, init);
          };""" % (json.dumps(EV), json.dumps(SESSION["user"])))
        pg = await ctx.new_page()
        await pg.goto(BASE + "/")
        await pg.get_by_text("Atelier peinture de Noël").first.wait_for(timeout=15000)
        await pg.evaluate("navigator.serviceWorker.ready")
        await pg.reload(); await pg.get_by_text("Atelier peinture de Noël").first.wait_for(timeout=15000)  # le SW contrôle la page
        await ctx.set_offline(True)
        await pg.reload()
        try:
            await pg.get_by_text("Atelier peinture de Noël").first.wait_for(timeout=15000)
            print("OK : l'appli s'ouvre hors connexion avec la dernière liste")
            code = 0
        except Exception:
            print("ÉCHEC : rien d'affiché hors connexion"); code = 1
        await b.close()
        sys.exit(code)

asyncio.run(main())
