-- « Mes sorties » : sorties gardées, rappel 2 heures avant, avis après la sortie.
-- Les infos utiles sont recopiées pour survivre au nettoyage de la table events.
create table saved_events (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  event_id    text not null,
  title       text not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  address     text,
  commune     text,
  source_url  text,
  created_at  timestamptz not null default now(),
  reminded_at timestamptz,
  attended    boolean,
  rating      text check (rating in ('bien', 'moyen')),
  answered_at timestamptz,
  unique (user_id, event_id)
);
create index saved_events_starts_idx on saved_events (starts_at) where reminded_at is null;

alter table saved_events enable row level security;
create policy saved_own on saved_events for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on saved_events to authenticated;
grant usage on sequence saved_events_id_seq to authenticated;
grant all on saved_events to service_role;
grant usage on sequence saved_events_id_seq to service_role;

-- Rappels à envoyer : sorties qui commencent dans les 2 prochaines heures, pas encore rappelées.
create function due_reminders(at timestamptz) returns table (
  id bigint, user_id uuid, event_id text, title text, starts_at timestamptz, commune text, push_subscription jsonb
)
language sql stable security definer set search_path = public as $$
  select s.id, s.user_id, s.event_id, s.title, s.starts_at, s.commune, p.push_subscription
    from saved_events s join profiles p on p.user_id = s.user_id
   where s.reminded_at is null
     and p.push_subscription is not null
     and s.starts_at > at
     and s.starts_at <= at + interval '2 hours'
   order by s.starts_at
$$;

create function mark_reminded(saved_id bigint) returns void
language sql security definer set search_path = public as $$
  update saved_events set reminded_at = now() where id = saved_id;
$$;

revoke execute on function due_reminders(timestamptz) from public, anon, authenticated;
revoke execute on function mark_reminded(bigint) from public, anon, authenticated;
grant execute on function due_reminders(timestamptz), mark_reminded(bigint) to service_role;
