-- Rappels au choix (un ou plusieurs) : 30 min, 1 h, 2 h, 3 h avant, ou la veille à 19 h (heure de Paris).
alter table saved_events add column remind text[] not null default '{2h}';
alter table saved_events add column reminded text[] not null default '{}';
alter table saved_events add constraint saved_remind_codes check (remind <@ array['30m','1h','2h','3h','veille']::text[]);

create function reminder_time(starts timestamptz, code text) returns timestamptz
language sql immutable as $$
  select case code
    when '30m' then starts - interval '30 minutes'
    when '1h'  then starts - interval '1 hour'
    when '2h'  then starts - interval '2 hours'
    when '3h'  then starts - interval '3 hours'
    when 'veille' then ((date_trunc('day', starts at time zone 'Europe/Paris') - interval '1 day' + interval '19 hours')
                        at time zone 'Europe/Paris')
  end
$$;

drop function due_reminders(timestamptz);
drop function mark_reminded(bigint);

-- Un rappel est dû si son heure est passée depuis moins de 45 min (marge pour les retards du planificateur),
-- s'il n'a pas déjà été envoyé, si la sortie n'a pas commencé, et s'il tombe après le moment où la sortie a été gardée.
create function due_reminders(at timestamptz) returns table (
  id bigint, user_id uuid, event_id text, title text, starts_at timestamptz, commune text,
  push_subscription jsonb, code text
)
language sql stable security definer set search_path = public as $$
  select s.id, s.user_id, s.event_id, s.title, s.starts_at, s.commune, p.push_subscription, c.code
    from saved_events s
    join profiles p on p.user_id = s.user_id
    cross join lateral unnest(s.remind) as c(code)
   where p.push_subscription is not null
     and s.starts_at > at
     and not (c.code = any(s.reminded))
     and reminder_time(s.starts_at, c.code) <= at
     and reminder_time(s.starts_at, c.code) > at - interval '45 minutes'
     and reminder_time(s.starts_at, c.code) > s.created_at
   order by s.starts_at
$$;

create function mark_reminded(saved_id bigint, code text) returns void
language sql security definer set search_path = public as $$
  update saved_events set reminded = array_append(reminded, code), reminded_at = now()
   where id = saved_id and not (code = any(reminded));
$$;

revoke execute on function due_reminders(timestamptz) from public, anon, authenticated;
revoke execute on function mark_reminded(bigint, text) from public, anon, authenticated;
grant execute on function due_reminders(timestamptz), mark_reminded(bigint, text) to service_role;
