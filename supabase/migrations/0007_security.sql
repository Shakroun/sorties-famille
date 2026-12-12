-- Verrous de sécurité (revue de décembre 2026)
set search_path = public, extensions;

-- 1. Signalements : réservés aux personnes connectées, un seul par personne et par sortie.
--    (avant : n'importe qui pouvait masquer une sortie en inventant 3 identifiants)
drop policy if exists reports_insert on reports;
revoke insert on reports from anon;
create policy reports_insert on reports for insert to authenticated with check (device_id = auth.uid()::text);

-- 2. Les compteurs d'usage d'un compte sont effacés avec lui.
delete from activity a where a.user_id is not null and not exists (select 1 from auth.users u where u.id = a.user_id);
alter table activity add constraint activity_user_fk foreign key (user_id) references auth.users(id) on delete cascade;

-- 3. Abonnement aux notifications : uniquement vers une adresse https (pas de requête vers le réseau interne).
alter table profiles add constraint profiles_push_https
  check (push_subscription is null or (push_subscription->>'endpoint') like 'https://%');

-- 4. Tailles raisonnables pour les textes saisis ou recopiés.
alter table profiles add constraint profiles_text_sizes
  check (coalesce(length(commune), 0) <= 120 and coalesce(length(commune_insee), 0) <= 10
         and coalesce(cardinality(categories), 0) <= 20);
alter table saved_events add constraint saved_text_sizes
  check (length(title) <= 300 and coalesce(length(address), 0) <= 300 and coalesce(length(commune), 0) <= 120
         and coalesce(length(source_url), 0) <= 1000 and length(event_id) <= 300);
alter table reports add constraint reports_device_size check (length(device_id) <= 64);
alter table activity add constraint activity_text_sizes check (coalesce(length(device_id), 0) <= 64 and coalesce(length(event_id), 0) <= 300);

-- 5. Recherche plafonnée (500 résultats par défaut, 1000 au maximum).
drop function events_near(float8, float8, int, timestamptz, timestamptz, numeric, int[], text[]);
create function events_near(
  lat float8, lon float8, radius_km int,
  date_from timestamptz, date_to timestamptz,
  max_price numeric, child_ages int[], categories text[],
  max_rows int default 500
) returns table (
  id text, source text, title text, summary text,
  starts_at timestamptz, ends_at timestamptz,
  address text, commune text, postcode text,
  price_min numeric, is_free boolean, age_min int, age_max int,
  category text, organizer text, is_municipal boolean,
  source_url text, image_url text,
  event_lat float8, event_lon float8, distance_km float8
)
language sql stable security definer set search_path = public, extensions as $$
  with p as (select ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography as pt)
  select e.id, e.source, e.title, e.summary, e.starts_at, e.ends_at,
         e.address, e.commune, e.postcode,
         e.price_min, e.is_free, e.age_min, e.age_max,
         e.category, e.organizer, e.is_municipal, e.source_url, e.image_url,
         ST_Y(e.geom::geometry), ST_X(e.geom::geometry),
         ST_Distance(e.geom, p.pt) / 1000.0
    from events e, p
   where not e.hidden
     and e.ends_at >= date_from
     and e.starts_at <= date_to
     and ST_DWithin(e.geom, p.pt, radius_km * 1000)
     and (e.is_free is true or e.price_min is null or e.price_min <= max_price)
     and (coalesce(cardinality(child_ages), 0) = 0 or exists (
            select 1 from unnest(child_ages) a
             where (e.age_min is null or a >= e.age_min)
               and (e.age_max is null or a <= e.age_max)))
     and (coalesce(cardinality(categories), 0) = 0 or e.category = any(categories))
   order by e.is_municipal desc,
            (e.price_min is null and e.is_free is null) asc,
            (e.age_min is null and e.age_max is null) asc,
            e.starts_at asc,
            ST_Distance(e.geom, p.pt) asc
   limit least(greatest(coalesce(max_rows, 500), 1), 1000)
$$;
grant execute on function events_near(float8, float8, int, timestamptz, timestamptz, numeric, int[], text[], int) to anon, authenticated, service_role;
