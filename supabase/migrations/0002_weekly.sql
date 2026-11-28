-- Destinataires de la sélection du jeudi (réservé au rôle service, utilisé par notifier/weekly.py)
create function weekly_recipients() returns table (
  user_id uuid, commune text, lat float8, lon float8,
  max_price numeric, radius_km int, categories text[], days int[],
  push_subscription jsonb, birth_years int[]
)
language sql stable security definer set search_path = public, extensions as $$
  select p.user_id, p.commune, ST_Y(p.home::geometry), ST_X(p.home::geometry),
         p.max_price, p.radius_km, p.categories, p.days, p.push_subscription,
         coalesce((select array_agg(c.birth_year order by c.birth_year) from children c where c.user_id = p.user_id), '{}')
    from profiles p
   where p.weekly_opt_in and p.home is not null
$$;
revoke execute on function weekly_recipients() from public, anon, authenticated;
