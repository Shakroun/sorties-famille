# Sorties en famille : phase 1. Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mettre en ligne une application web installable (PWA) qui montre aux familles en France les événements temporaires et datés près de chez elles, surtout les événements municipaux. Une collecte automatique gratuite l'alimente, et une sélection est envoyée chaque jeudi.

**Architecture:** Un collecteur Python, planifié sur GitHub Actions, lit OpenAgenda et l'export CSV DATAtourisme. Il normalise les événements, les classe par règles (sans IA), retire les doublons et les enregistre dans Supabase (Postgres + PostGIS). Une fonction SQL `events_near` sert toutes les recherches. L'application Expo (expo-router, TypeScript) est exportée en site web statique. Un job hebdomadaire envoie la sélection du jeudi par notification web (VAPID) ou par e-mail (SendGrid), ainsi que le récapitulatif des signalements au porteur.

**Tech Stack:** Python 3.12, pytest, requests, supabase-py, pywebpush, sendgrid · Supabase (Postgres 15, PostGIS, Auth par lien magique, RLS) · Expo SDK (dernière version stable), expo-router, TypeScript, jest + @testing-library/react-native · API Adresse (`api-adresse.data.gouv.fr`, gratuite) · GitHub Actions, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-11-28-sorties-famille-design.md`

## Global Constraints

- Budget phase 1 : **0 € par mois**. Uniquement des offres gratuites. **Aucun appel à une IA** dans la collecte ou l'application.
- Sources de la phase 1 : **OpenAgenda et DATAtourisme uniquement**. Pas de Tavily, pas de lecture des sites des mairies.
- Interface **en français**. Les textes de l'interface sont regroupés dans `app/src/i18n/fr.ts` (prêt pour d'autres langues).
- **Aucune clé API dans le dépôt** ni dans le code envoyé au navigateur, sauf la clé publique `anon` de Supabase et la clé publique VAPID. Les secrets sont dans les secrets GitHub ou dans des fichiers `.env` ignorés par Git.
- Enfants : on stocke **uniquement l'année de naissance**, jamais de nom.
- Adresse enregistrée : stockée au niveau de la **commune** (nom, code INSEE et centre de la commune), jamais l'adresse exacte.
- Préférences par défaut : **15 € par personne**, **30 km**.
- Envoi hebdomadaire : **le jeudi**. La collecte tourne au minimum **le lundi et le mercredi**.
- Événement masqué automatiquement après **3 signalements**.
- Prix ou âge inconnus : affichés avec la mention **« non précisé »**, classés après les autres. Avec plusieurs enfants, il suffit que l'événement convienne à **un** enfant.
- On stocke un **résumé court (≤ 300 caractères)** et le lien vers la source. L'image n'est reprise que si la source fournit une licence ouverte.
- Pas de publicité en phase 1. Pas d'outil de suivi tiers ni de cookie publicitaire.
- Fuseau horaire de référence pour les « jours » : **Europe/Paris**.

## Review Focus

1. **Événements de longue durée.** Un atelier qui dure 21 jours (vacances) doit être gardé. Une « exposition » ouverte 90 jours ou plus, ou un lieu aux horaires quotidiens, doit être écartée comme « permanente ». Le test est dans la tâche 3.
2. **Fuseau horaire.** Un événement le dimanche à 23 h 30, heure de Paris (donc lundi en UTC), doit apparaître dans « ce week-end ». Les tests sont dans les tâches 5 et 8.
3. **Position refusée ou indisponible.** L'application doit proposer de saisir une commune (recherche via l'API Adresse), et ne jamais rester bloquée sur un écran vide. Le test est dans la tâche 8.
4. **Événement sans coordonnées GPS.** On géocode l'adresse ou la commune avec l'API Adresse. Si ça échoue, l'événement est ignoré, sans faire planter la collecte. Le test est dans la tâche 4.
5. **Collecte relancée deux fois.** La deuxième exécution ne crée aucun doublon et n'efface ni `report_count` ni `hidden`. Le test est dans la tâche 5.

---

## Structure des fichiers

```
sorties-famille/
  supabase/migrations/0001_init.sql        # tables, RLS, trigger signalements, events_near, delete_my_account
  collector/
    models.py          # dataclass Event + constantes de catégories
    sources/openagenda.py   # fetch + map OpenAgenda → Event
    sources/datatourisme.py # téléchargement CSV + map → Event
    geocode.py         # API Adresse (géocodage avec cache)
    classify.py        # règles : permanent ?, enfants ?, âge, prix, catégorie, municipal
    dedupe.py          # clé de doublon + fusion
    store.py           # upsert Supabase
    run.py             # orchestration
    config/openagenda_agendas.txt  # UID des agendas suivis
    discover_agendas.py # outil : liste les agendas municipaux
    tests/ (fixtures/*.json|csv, test_*.py)
  notifier/
    weekly.py          # sélection du jeudi + envoi push/e-mail + récap signalements
    tests/test_weekly.py
  tests/sql/test_events_near.py   # tests SQL sur Postgres+PostGIS local
  app/                 # Expo
    app/_layout.tsx, index.tsx, event/[id].tsx, preferences.tsx, compte.tsx, confidentialite.tsx
    src/lib/supabase.ts, prefs.ts, location.ts, dates.ts, api.ts, push.ts
    src/i18n/fr.ts
    src/components/EventCard.tsx
    public/sw.js       # service worker (push web)
    __tests__/*.test.ts(x)
  .github/workflows/collect.yml, weekly.yml, deploy-web.yml, tests.yml
  .gitignore, .env.example, README.md
```

---

### Task 0 : préparatifs manuels (à faire par le porteur, avec Claude qui le guide)

Il n'y a pas de code dans cette tâche. Ce sont des comptes et des clés à créer. Chaque point a une vérification.

- [ ] **Régénérer les clés de l'ancien agent** (Tavily, IA, SendGrid) qui ont été exposées dans le commit `c6f62de`. Vérification : l'ancienne clé SendGrid est révoquée dans le tableau de bord SendGrid.
- [ ] **Créer un dépôt GitHub `sorties-famille`** et relier GitHub à Claude (Paramètres → Connecteurs). Vérification : Claude voit le dépôt.
- [ ] **Créer un projet Supabase** gratuit, région UE (Paris ou Francfort). Activer l'extension `postgis`. Vérification : on récupère `SUPABASE_URL`, la clé `anon` et la clé `service_role`.
- [ ] **Créer un compte OpenAgenda** et récupérer la clé de lecture (`OPENAGENDA_KEY`).
- [ ] **Vérifier l'expéditeur SendGrid** (adresse de l'expéditeur vérifiée).
- [ ] **Générer les clés VAPID** (`npx web-push generate-vapid-keys`).
- [ ] **Saisir les secrets** dans GitHub → Settings → Secrets : `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `OPENAGENDA_KEY`, `SENDGRID_API_KEY`, `EMAIL_FROM`, `OWNER_EMAIL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`.

---

### Task 1 : squelette du dépôt et CI de tests

**Files:**
- Create: `.gitignore` (inclut `.env`, `*.xlsx`, `node_modules/`, `__pycache__/`, `app/dist/`), `.env.example` (noms des variables, sans valeurs), `README.md`, `collector/requirements.txt`, `collector/__init__.py`, `.github/workflows/tests.yml`
- Test: `collector/tests/test_smoke.py`

- [ ] **Step 1 : écrire le test** `test_env_example_has_no_values` : chaque ligne non vide de `.env.example` correspond au format `^[A-Z_]+=$`.
- [ ] **Step 2 : lancer le test pour vérifier qu'il échoue.** Commande : `pytest collector/tests/test_smoke.py -v`. Résultat attendu : FAIL (fichier absent).
- [ ] **Step 3 : créer les fichiers.** `tests.yml` lance `pytest` (collector, notifier, tests/sql avec un service `postgis/postgis:15-3.4`) et `npm test` dans `app/` à chaque push.
- [ ] **Step 4 : lancer le test pour vérifier qu'il passe.** Résultat attendu : PASS.
- [ ] **Step 5 : commit.** `git commit -m "chore: squelette du dépôt et CI de tests"`

---

### Task 2 : schéma de la base et fonction `events_near`

**Files:**
- Create: `supabase/migrations/0001_init.sql`
- Test: `tests/sql/test_events_near.py` (pytest + psycopg ; applique la migration sur une base vide ; la fixture `db` crée le schéma `auth` minimal avec `auth.users(id uuid)` et `auth.uid()` simulable)

**Interfaces:**
- Produces (tables) :
  - `events(id text pk, source text, source_id text, title text not null, summary text, starts_at timestamptz not null, ends_at timestamptz not null, address text, commune text, postcode text, geom geography(Point,4326) not null, price_min numeric null, is_free boolean null, age_min int null, age_max int null, category text not null, organizer text, is_municipal boolean not null default false, source_url text not null, image_url text null, dedupe_key text not null, hidden boolean not null default false, report_count int not null default 0, updated_at timestamptz default now())`, avec un index GIST sur `geom` et un index sur `starts_at`.
  - `profiles(user_id uuid pk refs auth.users on delete cascade, commune text, commune_insee text, home geography(Point,4326), max_price numeric default 15, radius_km int default 30, categories text[] default '{}', days int[] default '{6,7}', school_holidays boolean default false, weekly_opt_in boolean default true, push_subscription jsonb null)`
  - `children(id bigserial pk, user_id uuid refs auth.users on delete cascade, birth_year int not null check (birth_year between 2000 and 2100))`
  - `reports(id bigserial pk, event_id text refs events on delete cascade, reason text check (reason in ('erreur','annule','pas_enfants')), device_id text, created_at timestamptz default now(), unique(event_id, device_id))`
  - `activity(id bigserial pk, user_id uuid null, device_id text, kind text check (kind in ('visit','weekly_click','source_click','attended')), event_id text null, created_at timestamptz default now())`
- Produces (fonctions) :
  - `events_near(lat float8, lon float8, radius_km int, date_from timestamptz, date_to timestamptz, max_price numeric, child_ages int[], categories text[]) returns table(<toutes les colonnes de events sauf geom/dedupe_key/hidden/report_count>, lat float8, lon float8, distance_km float8)`
  - Trigger `on_report_insert` : `report_count += 1` ; `hidden = true` quand `report_count >= 3`.
  - `delete_my_account()` en security definer : supprime `auth.users` où `id = auth.uid()`.
- RLS : `events` lisible par `anon` si `hidden = false` ; `reports` et `activity` ouverts en insertion à `anon` (sans lecture) ; `profiles` et `children` limités à `user_id = auth.uid()`.

Règles de `events_near`, dans cet ordre :
- **Filtres :** `hidden = false`, `ends_at >= date_from`, `starts_at <= date_to`, `ST_DWithin(geom, point, radius_km*1000)`.
- **Prix :** `is_free` est vrai, ou `price_min` est NULL, ou `price_min <= max_price`.
- **Âge :** il suffit qu'un âge de `child_ages` vérifie `(age_min IS NULL OR a >= age_min) AND (age_max IS NULL OR a <= age_max)`. Si `child_ages` est vide, pas de filtre.
- **Catégories :** pas de filtre si `categories` est vide.
- **Tri :** `is_municipal DESC`, puis `(price_min IS NULL AND is_free IS NULL) ASC`, puis `(age_min IS NULL AND age_max IS NULL) ASC`, puis `starts_at ASC`, puis `distance_km ASC`.

- [ ] **Step 1 : écrire les tests.**
  - `test_radius_excludes_far_event` : un événement à 35 km est absent avec `radius_km=30`, présent avec 40.
  - `test_price_filter_keeps_free_and_unknown` : prix 20 € → absent ; `is_free` vrai → présent ; prix NULL → présent mais classé après un événement à 5 €.
  - `test_age_matches_any_child` : `age_min=6, age_max=10`, `child_ages={3,8}` → présent ; `{3,4}` → absent.
  - `test_municipal_first` : deux événements le même jour → celui qui a `is_municipal` en premier.
  - `test_hidden_after_three_reports` : 3 insertions dans `reports` avec des `device_id` différents → `hidden` vrai et absent de `events_near`. Le même `device_id` deux fois → erreur d'unicité.
  - `test_ongoing_event_included` : un événement commencé avant `date_from` et fini après → présent.
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.** Commande : `pytest tests/sql -v`. Résultat attendu : FAIL.
- [ ] **Step 3 : écrire `0001_init.sql`** selon les interfaces ci-dessus.
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.** Résultat attendu : 6 PASS.
- [ ] **Step 5 : appliquer la migration sur le projet Supabase** (SQL Editor, ou `supabase db push`). Vérification : `select events_near(48.94,2.16,30,now(),now()+interval '7 days',15,'{}','{}');` renvoie 0 ligne sans erreur.
- [ ] **Step 6 : commit.** `git commit -m "feat(db): schéma, RLS, signalements et events_near"`

---

### Task 3 : modèle `Event` et règles de classement

**Files:**
- Create: `collector/models.py`, `collector/classify.py`
- Test: `collector/tests/test_classify.py`

**Interfaces:**
- Produces :
  - `@dataclass Event` avec les mêmes champs que la table `events`, sauf que `geom` est remplacé par `lat: float | None`, `lon: float | None`, et sans `hidden`/`report_count`. Plus `description_raw: str` (non stocké) et `image_license_open: bool`.
  - `CATEGORIES = ("atelier","spectacle","fete","sport","nature","culture","autre")`
  - `is_permanent(e: Event) -> bool`
  - `is_for_children(e: Event) -> bool`
  - `extract_age(text: str) -> tuple[int|None, int|None]`
  - `extract_price(text: str) -> tuple[numeric|None, bool|None]` (renvoie `(price_min, is_free)`)
  - `categorize(e: Event) -> str`
  - `is_municipal_org(organizer: str, agenda_title: str = "") -> bool`
  - `classify(e: Event, agenda_title: str = "") -> Event | None` : renvoie None si l'événement est rejeté, sinon l'événement complété (âge, prix, catégorie, `is_municipal`, `summary` tronqué à 300 caractères au dernier mot).

Règles (valeurs fixées par la spec ou par ce plan) :
- **Permanent** si `ends_at - starts_at >= 90 jours`, ou si le texte contient l'un de : « visite libre », « exposition permanente », « horaires d'ouverture », « ouvert tous les jours », « collection permanente ».
- **Pour enfants** si l'un des champs d'âge est renseigné avec `age_min <= 12`, ou si le texte contient l'un de : « enfant », « enfants », « jeune public », « famille », « familial », « dès », « à partir de », « conte », « atelier », « goûter », « kids », « parent ». Rejeté si le texte contient « soirée adulte », « réservé aux adultes », « +18 », « interdit aux moins de ».
- **Âge :** formats « dès 4 ans » ou « à partir de 4 ans » → (4, None) ; « 4-8 ans », « 4 à 8 ans » ou « de 4 à 8 ans » → (4, 8) ; « 0-3 ans » → (0, 3) ; « tout public » ou « tous âges » → (0, None) ; sinon (None, None).
- **Prix :** « gratuit », « entrée libre » ou « accès libre » → (0, True) ; le plus petit montant « N € » ou « N,NN € » → (N, False) ; sinon (None, None).
- **Catégorie :** par mots-clés, dans l'ordre suivant (le premier trouvé gagne) : atelier (« atelier », « initiation », « stage », « créatif ») ; spectacle (« spectacle », « théâtre », « marionnette », « concert », « cirque », « cinéma ») ; fete (« fête », « carnaval », « marché de noël », « festival », « kermesse ») ; sport (« sport », « course », « tournoi », « randonnée ») ; nature (« nature », « jardin », « ferme », « forêt », « balade ») ; culture (« musée », « exposition », « conte », « lecture », « médiathèque », « bibliothèque ») ; sinon « autre ».
- **Municipal** si `organizer` ou `agenda_title` (en minuscules) contient l'un de : « mairie », « ville de », « commune de », « médiathèque », « bibliothèque municipale », « centre culturel municipal », « maison de quartier », « cdc », « agglomération », « métropole ».

- [ ] **Step 1 : écrire les tests**, un ou plusieurs `assert` par règle :
  - `test_extract_age_formats` : `extract_age("Dès 4 ans") == (4, None)` ; `extract_age("de 6 à 10 ans") == (6, 10)` ; `extract_age("0-3 ans") == (0, 3)` ; `extract_age("Tout public") == (0, None)` ; `extract_age("Conférence") == (None, None)`.
  - `test_extract_price` : `extract_price("Entrée libre") == (0, True)` ; `extract_price("Tarif : 8 € / réduit 5,50 €") == (5.5, False)` ; `extract_price("Sur réservation") == (None, None)`.
  - `test_permanent_long_duration` : 21 jours → False ; 90 jours → True (Review Focus 1).
  - `test_permanent_keywords` : « Exposition permanente du musée » → True.
  - `test_adult_only_rejected` : « Soirée adulte quiz » → `classify(...) is None`.
  - `test_municipal_detection` : `is_municipal_org("Médiathèque de Houilles") is True` ; `is_municipal_org("Les Ateliers de Léa SARL") is False`.
  - `test_summary_truncated` : une description de 1 000 caractères donne `len(summary) <= 300`, sans mot coupé.
  - `test_categorize_first_match_wins` : « Atelier conte et marionnettes » → "atelier".
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.** Résultat attendu : FAIL (`ImportError`).
- [ ] **Step 3 : implémenter `models.py` et `classify.py`.** Les comparaisons se font sur le texte en minuscules et sans accents (`unicodedata`).
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.** Résultat attendu : PASS.
- [ ] **Step 5 : commit.** `git commit -m "feat(collector): modèle Event et règles de classement"`

---

### Task 4 : sources OpenAgenda et DATAtourisme, géocodage

**Files:**
- Create: `collector/sources/openagenda.py`, `collector/sources/datatourisme.py`, `collector/geocode.py`, `collector/discover_agendas.py`, `collector/config/openagenda_agendas.txt`
- Test: `collector/tests/test_sources.py`, `collector/tests/fixtures/openagenda_events.json`, `collector/tests/fixtures/datatourisme_sample.csv`

**Interfaces:**
- Consumes : `Event` (tâche 3).
- Produces :
  - `fetch_openagenda(agenda_uid: str, key: str, session) -> tuple[list[Event], str]` : renvoie les événements et le titre de l'agenda. Appelle `GET https://api.openagenda.com/v2/agendas/{uid}/events?key=…&relative[]=ongoing&relative[]=upcoming&detailed=1&size=300`, avec pagination par `after`. Il y a un `Event` par **occurrence** (`timings`) dans les 60 prochains jours. `id = f"openagenda:{uid}:{eventUid}:{timing_start_iso}"`. Les événements dont `status` signale une annulation (valeur 6 = annulé selon la doc OpenAgenda, à vérifier à l'implémentation) sont ignorés.
  - `fetch_datatourisme(csv_url: str, session) -> list[Event]` : télécharge l'export CSV simplifié des événements (FMA) publié sur data.gouv.fr (colonnes `id, label, type, theme, startdate, enddate, street, …, comment`). L'URL stable de la ressource est relevée sur la page data.gouv « DATAtourisme » et mise dans la variable `DATATOURISME_CSV_URL`. On ne garde que les lignes dont `enddate >= aujourd'hui`. `id = f"datatourisme:{id}"`.
  - `geocode(address: str|None, commune: str|None, postcode: str|None, session, cache: dict) -> tuple[float, float] | None` : interroge `https://api-adresse.data.gouv.fr/search/?q=…&limit=1` ; le cache est indexé par la chaîne de requête.
  - `discover_agendas.py` : outil manuel qui appelle `GET /v2/agendas?search=<terme>&size=100` pour les termes « mairie », « ville de », « médiathèque », « bibliothèque », « culture » ; écrit `uid<TAB>titre` dans `config/openagenda_agendas.txt`. Le porteur peut relire la liste.
- Les champs OpenAgenda `age.min`/`age.max` et `conditions` (texte des tarifs) alimentent l'âge et le prix avant les règles de la tâche 3 (les valeurs structurées priment).

- [ ] **Step 1 : écrire les tests** avec des fixtures et `requests-mock` (aucun appel réseau) :
  - `test_openagenda_one_event_per_timing` : un événement avec 2 occurrences donne 2 `Event` avec des `id` distincts.
  - `test_openagenda_cancelled_skipped`.
  - `test_openagenda_structured_age_wins` : `age={min:3,max:6}` → `age_min=3, age_max=6`, même si la description dit « dès 8 ans ».
  - `test_datatourisme_past_rows_dropped`.
  - `test_missing_coords_geocoded` : un `Event` sans `lat`/`lon` mais avec une commune → coordonnées issues de l'API Adresse simulée (Review Focus 4).
  - `test_geocode_failure_returns_none` : l'API renvoie 0 résultat → `None`, sans exception.
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.** Résultat attendu : FAIL.
- [ ] **Step 3 : implémenter les deux sources et `geocode`.** Chaque source attrape les erreurs HTTP **par agenda ou par fichier**, les journalise et continue.
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.** Résultat attendu : PASS.
- [ ] **Step 5 : vérification réelle.** Lancer `python -m collector.discover_agendas` avec la vraie clé, puis `fetch_openagenda` sur 3 agendas de la liste. Vérification : au moins un événement contient une date, une commune et un lien. Sinon, ajuster les noms de champs à la doc actuelle d'OpenAgenda et mettre à jour la fixture.
- [ ] **Step 6 : commit.** `git commit -m "feat(collector): sources OpenAgenda, DATAtourisme et géocodage"`

---

### Task 5 : doublons, enregistrement et orchestration ; workflow de collecte

**Files:**
- Create: `collector/dedupe.py`, `collector/store.py`, `collector/run.py`, `.github/workflows/collect.yml`
- Test: `collector/tests/test_dedupe.py`, `collector/tests/test_run.py`

**Interfaces:**
- Consumes : `fetch_openagenda`, `fetch_datatourisme`, `geocode`, `classify`.
- Produces :
  - `dedupe_key(e: Event) -> str` : SHA-1 de `titre_normalisé|date_locale_Europe/Paris(starts_at)|commune_normalisée`. La normalisation passe en minuscules, retire les accents et ne garde que les caractères alphanumériques.
  - `merge(events: list[Event]) -> list[Event]` : un seul événement par clé. On garde celui qui a le plus de champs non vides ; en cas d'égalité, OpenAgenda passe avant DATAtourisme. Les champs vides sont complétés par l'autre événement.
  - `upsert_events(client, events: list[Event]) -> int` : upsert sur `id` qui **ne met jamais à jour** `hidden` ni `report_count`. Les colonnes envoyées n'incluent pas ces deux champs. `geom` est écrit `SRID=4326;POINT(lon lat)`.
  - `run(sources_cfg, client, session) -> dict` : enchaîne collecte, géocodage, classement, doublons et upsert. Renvoie `{"fetched":…, "kept":…, "stored":…, "errors":…}`.
- `collect.yml` : cron `0 2 * * 1,3` (lundi et mercredi à 02 h 00 UTC) et `workflow_dispatch`. Il lance `python -m collector.run`.

- [ ] **Step 1 : écrire les tests.**
  - `test_same_workshop_two_sources_merged` : même titre (avec des accents différents), même jour, même commune → 1 événement de source OpenAgenda, dont l'`image_url` vient de DATAtourisme si elle manquait.
  - `test_dedupe_uses_paris_day` : `starts_at` le 07/12 à 23 h 30 heure de Paris (22 h 30 UTC) et la même chose le 07/12 à 10 h → même jour local, donc même clé (Review Focus 2).
  - `test_rerun_idempotent_keeps_reports` : avec un faux client en mémoire, `run` deux fois → même nombre de lignes ; une ligne marquée `hidden=True, report_count=3` entre les deux exécutions le reste (Review Focus 5).
  - `test_one_source_failing_does_not_stop_run` : OpenAgenda lève une exception → les événements DATAtourisme sont quand même enregistrés et `errors == 1`.
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.** Résultat attendu : FAIL.
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.** Résultat attendu : PASS.
- [ ] **Step 5 : vérification réelle.** Déclencher `collect.yml` à la main sur GitHub. Vérification : le job est vert, `stored > 0` dans les logs, et `select count(*) from events` > 0 dans Supabase.
- [ ] **Step 6 : commit.** `git commit -m "feat(collector): doublons, enregistrement et collecte planifiée"`

---

### Task 6 : application Expo, socle (données, préférences, dates)

**Files:**
- Create: `app/` (via `npx create-expo-app@latest app -t tabs` puis nettoyage), `app/src/lib/supabase.ts`, `app/src/lib/api.ts`, `app/src/lib/prefs.ts`, `app/src/lib/dates.ts`, `app/src/i18n/fr.ts`, `app/.env.example` (`EXPO_PUBLIC_SUPABASE_URL=`, `EXPO_PUBLIC_SUPABASE_ANON_KEY=`, `EXPO_PUBLIC_VAPID_PUBLIC_KEY=`)
- Test: `app/__tests__/dates.test.ts`, `app/__tests__/prefs.test.ts`

**Interfaces:**
- Produces :
  - `type Prefs = { birthYears: number[]; maxPrice: number; radiusKm: number; categories: string[]; days: number[]; schoolHolidays: boolean; place: { label: string; insee?: string; lat: number; lon: number } | null }`
  - `DEFAULT_PREFS: Prefs` : `maxPrice` 15, `radiusKm` 30, `days` [6,7], `categories` [], `schoolHolidays` false, `place` null.
  - `loadPrefs(): Promise<Prefs>` et `savePrefs(p: Prefs): Promise<void>` : stockage sur l'appareil (AsyncStorage) ; si le compte est connecté, synchronisation avec `profiles`/`children`.
  - `childAges(birthYears: number[], today: Date): number[]` (âge = année en cours − année de naissance).
  - `weekendWindow(now: Date): { from: Date; to: Date }` : du samedi 00 h 00 au dimanche 23 h 59 min 59 s, heure de Paris, pour le week-end à venir, ou le week-end en cours si `now` tombe un samedi ou un dimanche.
  - `nextDaysWindow(now: Date, days = 14)`
  - `fetchEvents(p: Prefs, win: {from: Date; to: Date}): Promise<EventItem[]>` : appel RPC `events_near`. Ensuite, filtrage local des jours : on garde un événement s'il chevauche au moins un jour de `p.days` (jour de la semaine à Paris, de 1 = lundi à 7 = dimanche).
  - `type EventItem` : les colonnes renvoyées par `events_near`.

- [ ] **Step 1 : écrire les tests.**
  - `test weekendWindow on Wednesday` : le mercredi 03/12/2026 donne de samedi 06/12 00 h 00 à dimanche 07/12 23 h 59 min 59 s, heure de Paris.
  - `test weekendWindow on Sunday` : le dimanche 07/12 à 15 h donne le même week-end.
  - `test Sunday 23:30 Paris event inside window` : `2026-12-07T22:30:00Z` est dans la fenêtre (Review Focus 2).
  - `test childAges` : `childAges([2019, 2022], new Date("2026-12-03")) == [7, 4]`.
  - `test loadPrefs returns defaults on empty storage`.
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.** Commande : `cd app && npm test`. Résultat attendu : FAIL.
- [ ] **Step 3 : implémenter.** Dates avec `date-fns-tz`. Tous les textes visibles dans `fr.ts`.
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.** Résultat attendu : PASS.
- [ ] **Step 5 : commit.** `git commit -m "feat(app): socle Expo, préférences, fenêtres de dates, accès aux événements"`

---

### Task 7 : écrans « Ce week-end » et fiche événement, signalement, « J'y suis allé »

**Files:**
- Create: `app/app/_layout.tsx`, `app/app/index.tsx`, `app/app/event/[id].tsx`, `app/src/components/EventCard.tsx`, `app/src/lib/activity.ts`
- Test: `app/__tests__/EventCard.test.tsx`, `app/__tests__/eventScreen.test.tsx`

**Interfaces:**
- Consumes : `loadPrefs`, `weekendWindow`, `nextDaysWindow`, `fetchEvents`, `EventItem`.
- Produces :
  - `logActivity(kind: 'visit'|'weekly_click'|'source_click'|'attended', eventId?: string)` : insertion dans `activity` avec un `device_id` aléatoire gardé sur l'appareil, et `user_id` si l'utilisateur est connecté. Un seul `visit` par jour et par appareil.
  - `reportEvent(eventId: string, reason: 'erreur'|'annule'|'pas_enfants'): Promise<'ok'|'deja_signale'>`
- Contenu fixé par la spec :
  - **Titre de l'accueil :** « Ce week-end près de chez vous ». Sous-titre : `📍 {commune} · {radiusKm} km`. Un onglet secondaire « Les 14 prochains jours ».
  - **Carte événement :** emoji de catégorie, titre, date courte (par exemple « Sam. 6 déc. »), nom du lieu ou de la commune, prix (« Gratuit », « 8 € » ou « Prix non précisé »), âge (« 4-8 ans », « Dès 4 ans » ou « Âge non précisé »), badge « Mairie » si `is_municipal`.
  - **Fiche :** dates et horaires, adresse avec un lien vers la carte (`https://www.openstreetmap.org/?mlat=…&mlon=…`), prix, âge, organisateur, résumé, bouton « Voir sur le site de l'organisateur » (enregistre `source_click`), bouton « J'y suis allé » (enregistre `attended`), bouton « Signaler » avec trois choix : « Information erronée », « Annulé », « Pas pour les enfants ».
  - **Liste vide :** le message « Rien de prévu près de chez vous ce week-end » et un bouton « Élargir à {radiusKm+20} km ». Pas de lieux de secours en phase 1, car la spec dit « peut » (renvoyé à une version suivante).
  - **Lien `?from=weekly`** à l'ouverture d'une fiche : enregistre `weekly_click`.

- [ ] **Step 1 : écrire les tests** (rendu avec `@testing-library/react-native`, `fetchEvents` simulé) :
  - `EventCard shows "Prix non précisé" and "Âge non précisé" when null`.
  - `EventCard shows Mairie badge when is_municipal`.
  - `empty list shows widen button and refetches with radius+20`.
  - `report twice returns deja_signale` : le deuxième insert renvoie une erreur d'unicité.
  - `opening event with from=weekly logs weekly_click`.
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.**
- [ ] **Step 3 : implémenter.** Design simple et familial, conforme à la maquette de la spec.
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.**
- [ ] **Step 5 : commit.** `git commit -m "feat(app): accueil, fiche événement, signalement, J'y suis allé"`

---

### Task 8 : position et préférences

**Files:**
- Create: `app/src/lib/location.ts`, `app/app/preferences.tsx`
- Test: `app/__tests__/location.test.ts`, `app/__tests__/preferences.test.tsx`

**Interfaces:**
- Produces :
  - `getCurrentPlace(): Promise<Place | null>` : expo-location (`requestForegroundPermissionsAsync` puis `getCurrentPositionAsync`), ensuite géocodage inverse vers la commune avec `https://api-adresse.data.gouv.fr/reverse/?lat=…&lon=…&type=municipality`. Renvoie le **centre de la commune** et son code INSEE, jamais les coordonnées exactes. Renvoie `null` si la permission est refusée ou en cas d'erreur.
  - `searchCommunes(q: string): Promise<Place[]>` : `https://api-adresse.data.gouv.fr/search/?q=…&type=municipality&limit=5`.
- Écran Préférences : enfants (ajouter ou retirer une année de naissance), budget (curseur de 0 à 50 €, 15 par défaut), distance (5, 10, 20, 30, 50 ou 100 km), catégories (puces, aucune = toutes), jours (puces Lun…Dim), point de recherche (« Ma position actuelle » ou « Choisir une commune »).
- Au **premier lancement** sans `place`, on affiche l'écran de choix du lieu. Si la position est refusée, le champ de recherche de commune s'ouvre directement.

- [ ] **Step 1 : écrire les tests.**
  - `getCurrentPlace returns null when permission denied`.
  - `getCurrentPlace returns municipality centroid not raw coords` : les coordonnées simulées 48.9412, 2.1633 donnent la commune « Sartrouville » avec le centre renvoyé par l'API, et non les coordonnées d'entrée.
  - `first launch with denied permission shows commune search` (Review Focus 3).
  - `saving prefs persists birth years only` : l'objet stocké n'a pas d'autre champ enfant que `birthYears`.
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.**
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.**
- [ ] **Step 5 : commit.** `git commit -m "feat(app): position par commune et écran préférences"`

---

### Task 9 : compte, notifications web, confidentialité, suppression du compte

**Files:**
- Create: `app/app/compte.tsx`, `app/app/confidentialite.tsx`, `app/src/lib/push.ts`, `app/public/sw.js`
- Test: `app/__tests__/compte.test.tsx`, `app/__tests__/push.test.ts`

**Interfaces:**
- Consumes : `savePrefs`, la RPC `delete_my_account`.
- Produces :
  - `subscribePush(): Promise<PushSubscriptionJSON | null>` : seulement si `'serviceWorker' in navigator && 'PushManager' in window`. Enregistre `/sw.js`, s'abonne avec `EXPO_PUBLIC_VAPID_PUBLIC_KEY` et sauvegarde dans `profiles.push_subscription`. Sinon, renvoie `null`.
  - `sw.js` : sur l'événement `push`, affiche `title`/`body` ; au clic, ouvre l'`url` du message.
- Écran Compte : connexion par lien magique (Supabase `signInWithOtp`), case « Recevoir ma sélection du jeudi » (`weekly_opt_in`), bouton « Activer les notifications » (masqué si non supporté, avec la mention « Vous la recevrez par e-mail »), bouton « Supprimer mon compte » avec confirmation (appelle `delete_my_account`, puis déconnexion et effacement des préférences locales).
- À la première connexion, les préférences locales sont envoyées vers `profiles`/`children`. L'adresse est enregistrée **au niveau de la commune uniquement**.
- Page Confidentialité : responsable du traitement « Slim Chakroun (à titre personnel, phase de test privée) » ; données traitées (e-mail, années de naissance, commune, préférences, abonnement aux notifications, compteurs d'usage) ; finalités ; durée (jusqu'à la suppression du compte) ; droits RGPD et contact via `OWNER_EMAIL` ; aucun partage ni publicité. Lien vers cette page dans le pied de page et sur l'écran Compte.

- [ ] **Step 1 : écrire les tests.**
  - `subscribePush returns null when PushManager missing`.
  - `notifications button hidden and email notice shown when push unsupported`.
  - `delete account calls rpc then clears local prefs`.
  - `first sign-in uploads local prefs with commune only` : la charge utile vers `profiles` contient `commune`, `commune_insee` et `home` (le centre), et aucune autre coordonnée.
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.**
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.**
- [ ] **Step 5 : commit.** `git commit -m "feat(app): compte, notifications web, confidentialité, suppression"`

---

### Task 10 : envoi du jeudi et récapitulatif des signalements

**Files:**
- Create: `notifier/weekly.py`, `notifier/__init__.py`, `.github/workflows/weekly.yml`
- Test: `notifier/tests/test_weekly.py`

**Interfaces:**
- Consumes : la RPC `events_near`, les tables `profiles`, `children`, `reports`, `events`.
- Produces :
  - `select_for_user(client, profile: dict, birth_years: list[int], now: datetime) -> list[dict]` : `events_near` sur `profile.home`, pour la fenêtre du week-end (même règle que `weekendWindow`), avec les préférences du profil ; on garde les **8 premiers**.
  - `send_push(sub: dict, payload: dict) -> bool` : pywebpush ; renvoie False si le code est 404 ou 410, et dans ce cas remet `push_subscription` à NULL.
  - `send_email(to: str, events: list[dict], commune: str) -> None` : SendGrid. Objet : « 🎈 Vos sorties en famille ce week-end à {commune} ». Chaque événement a un lien `{APP_URL}/event/{id}?from=weekly`. Un lien en bas de mail permet de se désabonner (vers `/compte`).
  - `run_weekly(client, now) -> dict` : pour chaque profil avec `weekly_opt_in` et `home` non NULL, envoie par push si un abonnement existe et que l'envoi réussit, **sinon par e-mail**. Si la sélection est vide, rien n'est envoyé. Envoie ensuite à `OWNER_EMAIL` le récapitulatif des signalements des 7 derniers jours (titre, commune, motifs, masqué ou non), seulement s'il y en a.
- `weekly.yml` : cron `0 7 * * 4` (jeudi 07 h 00 UTC, soit 8 h heure de Paris en hiver) et `workflow_dispatch`.

- [ ] **Step 1 : écrire les tests** (client et envois simulés) :
  - `test_push_used_when_subscription_valid`.
  - `test_falls_back_to_email_when_push_gone` : push renvoie 410 → e-mail envoyé et `push_subscription` remis à NULL.
  - `test_no_send_when_no_events`.
  - `test_max_eight_events`.
  - `test_owner_digest_only_when_reports`.
  - `test_email_links_tagged_weekly` : chaque lien se termine par `?from=weekly`.
- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent.**
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent.**
- [ ] **Step 5 : vérification réelle.** Déclencher `weekly.yml` à la main avec un compte de test (le porteur). Vérification : un e-mail ou une notification est reçu avec des événements à moins de 30 km de la commune.
- [ ] **Step 6 : commit.** `git commit -m "feat(notifier): sélection du jeudi et récap des signalements"`

---

### Task 11 : mise en ligne de la version web (PWA)

**Files:**
- Create: `.github/workflows/deploy-web.yml`, `app/public/manifest.json` (nom « Sorties en famille », `display: standalone`, icônes 192 et 512 px), configuration `app.json` (`web.output: "static"`, `experiments.baseUrl` égal au chemin GitHub Pages)
- Modify: `README.md` (comment installer l'application sur son téléphone : « Ajouter à l'écran d'accueil »)

- [ ] **Step 1 : vérifier l'export en local.** Commande : `cd app && npx expo export -p web`. Résultat attendu : le dossier `dist/` contient `index.html`, `manifest.json` et `sw.js`.
- [ ] **Step 2 : écrire `deploy-web.yml`.** À chaque push sur `main` : `npm ci`, `npm test`, `expo export -p web`, puis publication de `dist/` sur GitHub Pages. Les variables `EXPO_PUBLIC_*` viennent des secrets.
- [ ] **Step 3 : déployer et vérifier.** Ouvrir l'URL GitHub Pages sur un téléphone Android et un iPhone. Vérification : l'accueil affiche des événements réels autour de la commune choisie, la fiche s'ouvre, « Ajouter à l'écran d'accueil » fonctionne, et la page Confidentialité est accessible.
- [ ] **Step 4 : définir `APP_URL`** (secret GitHub) avec l'URL publiée, puis relancer `weekly.yml` à la main. Vérification : les liens du mail ouvrent bien la fiche.
- [ ] **Step 5 : commit.** `git commit -m "chore: déploiement web PWA sur GitHub Pages"`

---

## Hors de ce plan (versions suivantes, d'après la spec)

- **Phase 2 :** publication iOS et Android depuis le même code (EAS Build), bannières AdMob, notifications mobiles.
- **Source 3 :** lecture des sites des mairies (Tavily et IA) autour des communes des utilisateurs, quand il y aura un budget.
- **Espace mairies,** mise en avant d'organisateurs privés.
- **Option « vacances scolaires »** (le champ `school_holidays` existe déjà dans `profiles`, mais n'est pas encore utilisé) et **lieux de secours** quand la liste est vide.
