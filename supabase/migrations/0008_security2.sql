-- Verrous de sécurité, deuxième revue (relecteur indépendant, décembre 2026)
set search_path = public, extensions;

-- 1. Signalements liés au compte : supprimer son compte efface ses signalements,
--    on ne peut donc plus masquer une sortie en recréant des comptes l'un après l'autre.
delete from reports r where not exists (select 1 from auth.users u where u.id::text = r.device_id);
alter table reports add column user_id uuid references auth.users(id) on delete cascade default auth.uid();
update reports set user_id = device_id::uuid where user_id is null;

drop policy if exists reports_insert on reports;
create policy reports_insert on reports for insert to authenticated with check (
  device_id = auth.uid()::text
  and user_id = auth.uid()
  and coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false
);

-- Le compteur est recalculé à chaque ajout ou suppression (au lieu d'être seulement incrémenté).
drop trigger if exists reports_after_insert on reports;
create or replace function on_report_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare eid text; n int;
begin
  eid := case when tg_op = 'DELETE' then old.event_id else new.event_id end;
  select count(*) into n from reports where event_id = eid;
  update events set report_count = n, hidden = (n >= 3) where id = eid;
  return null;
end $$;
revoke execute on function on_report_change() from public;
create trigger reports_after_change after insert or delete on reports
  for each row execute function on_report_change();

update events e
   set report_count = c.n, hidden = (c.n >= 3)
  from (select ev.id, (select count(*) from reports r where r.event_id = ev.id)::int as n
          from events ev where ev.report_count > 0 or ev.hidden) c
 where e.id = c.id;

-- 2. Notifications : uniquement vers les vrais services (Google, Mozilla, Apple, Microsoft).
alter table profiles drop constraint if exists profiles_push_https;
update profiles set push_subscription = null
 where push_subscription is not null
   and (push_subscription->>'endpoint') !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)/';
alter table profiles add constraint profiles_push_known_service check (
  push_subscription is null
  or (push_subscription->>'endpoint') ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)/'
);

-- 3. Un téléphone = un seul compte : quand un compte l'enregistre, il est retiré des autres comptes.
update profiles p set push_subscription = null
 where p.push_subscription is not null
   and exists (select 1 from profiles q
                where q.push_subscription->>'endpoint' = p.push_subscription->>'endpoint'
                  and q.ctid > p.ctid);
create or replace function push_one_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.push_subscription is not null then
    update profiles set push_subscription = null
     where user_id <> new.user_id
       and push_subscription->>'endpoint' = new.push_subscription->>'endpoint';
  end if;
  return new;
end $$;
revoke execute on function push_one_account() from public;
create trigger profiles_push_one_account before insert or update of push_subscription on profiles
  for each row execute function push_one_account();
create unique index if not exists profiles_push_endpoint_unique
  on profiles ((push_subscription->>'endpoint')) where push_subscription is not null;

-- 4. Au plus 200 sorties gardées par compte.
create or replace function saved_events_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from saved_events where user_id = new.user_id) >= 200 then
    raise exception 'trop de sorties gardées (200 au maximum)';
  end if;
  return new;
end $$;
revoke execute on function saved_events_cap() from public;
create trigger saved_events_cap before insert on saved_events
  for each row execute function saved_events_cap();
