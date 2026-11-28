-- Sorties en famille : schéma initial (phase 1)
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
set search_path = public, extensions;

-- ---------- Événements ----------
create table events (
  id            text primary key,
  source        text not null,
  source_id     text not null,
  title         text not null,
  summary       text,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  address       text,
  commune       text,
  postcode      text,
  geom          extensions.geography(Point, 4326) not null,
  price_min     numeric,
  is_free       boolean,
  age_min       int,
  age_max       int,
  category      text not null check (category in ('atelier','spectacle','fete','sport','nature','culture','autre')),
  organizer     text,
  is_municipal  boolean not null default false,
  source_url    text not null,
  image_url     text,
  dedupe_key    text not null,
  hidden        boolean not null default false,
  report_count  int not null default 0,
  updated_at    timestamptz not null default now()
);
create index events_geom_idx on events using gist (geom);
create index events_starts_idx on events (starts_at);
create index events_ends_idx on events (ends_at);

-- ---------- Profils / enfants ----------
create table profiles (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  commune            text,
  commune_insee      text,
  home               extensions.geography(Point, 4326),
  max_price          numeric not null default 15,
  radius_km          int not null default 30,
  categories         text[] not null default '{}',
  days               int[] not null default '{6,7}',
  school_holidays    boolean not null default false,
  weekly_opt_in      boolean not null default true,
  push_subscription  jsonb
);

create table children (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  birth_year  int not null check (birth_year between 2000 and 2100)
);

-- ---------- Signalements / activité ----------
create table reports (
  id          bigserial primary key,
  event_id    text not null references events(id) on delete cascade,
  reason      text not null check (reason in ('erreur','annule','pas_enfants')),
  device_id   text not null,
  created_at  timestamptz not null default now(),
  unique (event_id, device_id)
);

create table activity (
  id          bigserial primary key,
  user_id     uuid,
  device_id   text,
  kind        text not null check (kind in ('visit','weekly_click','source_click','attended')),
  event_id    text,
  created_at  timestamptz not null default now()
);

-- Un événement signalé 3 fois est masqué.
create function on_report_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update events
     set report_count = report_count + 1,
         hidden = hidden or (report_count + 1 >= 3)
   where id = new.event_id;
  return new;
end $$;

create trigger reports_after_insert after insert on reports
  for each row execute function on_report_insert();

-- ---------- Recherche ----------
create function events_near(
  lat float8, lon float8, radius_km int,
  date_from timestamptz, date_to timestamptz,
  max_price numeric, child_ages int[], categories text[]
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
$$;

-- ---------- Suppression de compte ----------
create function delete_my_account() returns void
language sql security definer set search_path = public as $$
  delete from auth.users where id = auth.uid();
$$;

-- ---------- Sécurité (RLS) ----------
alter table events   enable row level security;
alter table profiles enable row level security;
alter table children enable row level security;
alter table reports  enable row level security;
alter table activity enable row level security;

create policy events_read on events for select to anon, authenticated using (not hidden);
create policy profiles_own on profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy children_own on children for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy reports_insert on reports for insert to anon, authenticated with check (true);
create policy activity_insert on activity for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

grant select on events to anon, authenticated;
grant select, insert, update, delete on profiles, children to authenticated;
grant insert on reports, activity to anon, authenticated;
grant usage on sequence reports_id_seq, activity_id_seq, children_id_seq to anon, authenticated;
grant execute on function events_near(float8, float8, int, timestamptz, timestamptz, numeric, int[], text[]) to anon, authenticated;
revoke execute on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;
