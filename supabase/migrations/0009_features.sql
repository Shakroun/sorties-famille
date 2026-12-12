-- Nouveautés de décembre 2026 : réservation obligatoire, avis des familles, plusieurs lieux enregistrés.
set search_path = public, extensions;

-- 1. Réservation : repérée à la collecte (« sur inscription », « réservation obligatoire »…) + lien pour réserver.
alter table events add column if not exists booking_required boolean not null default false;
alter table events add column if not exists booking_url text;
alter table events add constraint events_booking_url_web
  check (booking_url is null or (booking_url ~* '^https?://' and length(booking_url) <= 1000));

-- 2. Avis des familles : nombre de comptes ayant répondu « 😊 C'était bien » à la même sortie
--    (même titre, même commune ; souvent une séance précédente). Seul le nombre est visible.
create index if not exists saved_events_liked_idx on saved_events (lower(title), commune) where rating = 'bien';

create or replace function likes_for(t text, c text) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct s.user_id)::int from saved_events s
   where s.rating = 'bien' and lower(s.title) = lower(t) and s.commune is not distinct from c
$$;
revoke execute on function likes_for(text, text) from public, anon, authenticated;

create or replace function event_likes(ids text[]) returns table (id text, likes int)
language sql stable security definer set search_path = public as $$
  select e.id, likes_for(e.title, e.commune) from events e where e.id = any(ids[1:200])
$$;
revoke execute on function event_likes(text[]) from public;
grant execute on function event_likes(text[]) to anon, authenticated, service_role;

drop function events_near(float8, float8, int, timestamptz, timestamptz, numeric, int[], text[], int);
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
  booking_required boolean, booking_url text, likes int,
  event_lat float8, event_lon float8, distance_km float8
)
language sql stable security definer set search_path = public, extensions as $$
  with p as (select ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography as pt),
  found as (
    select e.*, ST_Distance(e.geom, p.pt) / 1000.0 as dist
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
              dist asc
     limit least(greatest(coalesce(max_rows, 500), 1), 1000)
  )
  select f.id, f.source, f.title, f.summary, f.starts_at, f.ends_at,
         f.address, f.commune, f.postcode,
         f.price_min, f.is_free, f.age_min, f.age_max,
         f.category, f.organizer, f.is_municipal, f.source_url, f.image_url,
         f.booking_required, f.booking_url, likes_for(f.title, f.commune),
         ST_Y(f.geom::geometry), ST_X(f.geom::geometry), f.dist
    from found f
   order by f.is_municipal desc,
            (f.price_min is null and f.is_free is null) asc,
            (f.age_min is null and f.age_max is null) asc,
            f.starts_at asc,
            f.dist asc
$$;
revoke execute on function events_near(float8, float8, int, timestamptz, timestamptz, numeric, int[], text[], int) from public;
grant execute on function events_near(float8, float8, int, timestamptz, timestamptz, numeric, int[], text[], int) to anon, authenticated, service_role;

-- 3. Lieux enregistrés en plus du lieu principal (« Chez mamie », « Vacances »…) : 3 au maximum.
alter table profiles add column if not exists extra_places jsonb not null default '[]';
alter table profiles add constraint profiles_extra_places_shape check (
  jsonb_typeof(extra_places) = 'array'
  and jsonb_array_length(extra_places) <= 3
  and length(extra_places::text) <= 2000
);

-- 4. Compteurs de partage (pour savoir si l'appli se fait connaître de bouche à oreille).
alter table activity drop constraint if exists activity_kind_check;
alter table activity add constraint activity_kind_check
  check (kind in ('visit', 'weekly_click', 'source_click', 'attended', 'share', 'share_open'));

-- 5. Type de chaque sortie gardée (pour les badges : « Petits artistes », « Explorateurs de médiathèques »…).
alter table saved_events add column if not exists category text
  check (category is null or category in ('atelier','spectacle','fete','sport','nature','culture','autre'));
