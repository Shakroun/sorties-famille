-- Corrections après revue : suivi des lignes obsolètes, lecture du profil (préférences sur un autre appareil).
set search_path = public, extensions;

alter table events add column last_seen_at timestamptz not null default now();
create index events_source_seen_idx on events (source, last_seen_at);

create function my_profile() returns table (
  commune text, commune_insee text, lat float8, lon float8,
  max_price numeric, radius_km int, categories text[], days int[], birth_years int[]
)
language sql stable security definer set search_path = public, extensions as $$
  select p.commune, p.commune_insee, ST_Y(p.home::geometry), ST_X(p.home::geometry),
         p.max_price, p.radius_km, p.categories, p.days,
         coalesce((select array_agg(c.birth_year order by c.birth_year) from children c where c.user_id = p.user_id), '{}')
    from profiles p
   where p.user_id = auth.uid()
$$;
revoke execute on function my_profile() from public, anon;
grant execute on function my_profile() to authenticated;
