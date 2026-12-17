-- The record of the game (F1). Everything that happens at a table is appended here, in order, by the
-- server alone: nobody writes a row directly, no row is ever changed, and a row goes only with its
-- campaign or with the person it belongs to (an account erasure). Rows that exist before this
-- migration (rolls, table_narrations, the companions' chronicle) stay where they are and are read as
-- before; only new events land here.

create table public.game_event_counters (
  campaign_id uuid primary key references public.campaigns (id) on delete cascade,
  last_seq bigint not null check (last_seq > 0)
);

alter table public.game_event_counters enable row level security;
revoke all on public.game_event_counters from public, anon, authenticated;

create function public.game_event_integer(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::numeric = pg_catalog.trunc((p_value #>> '{}')::numeric);
$$;

-- What each kind of event carries, and nothing else. A new kind comes with its own migration.
create function public.game_event_body_ok(p_kind text, p_body jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_body) = 'object' and case p_kind
      when 'message' then
        p_body - 'style' - 'text' = '{}'::jsonb
        and p_body ->> 'style' in ('action', 'speech', 'ooc')
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 2000
      when 'narration' then
        p_body - 'text' - 'speaker' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 4000
        and (not p_body ? 'speaker'
          or (jsonb_typeof(p_body -> 'speaker') = 'string'
            and pg_catalog.char_length(p_body ->> 'speaker') between 1 and 80))
      when 'roll' then
        p_body - 'roll_id' - 'spec' - 'purpose' - 'sealed' - 'hidden' - 'total' - 'success' = '{}'::jsonb
        and (p_body ->> 'roll_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and jsonb_typeof(p_body -> 'spec') = 'string'
        and pg_catalog.char_length(p_body ->> 'spec') between 1 and 64
        and jsonb_typeof(p_body -> 'purpose') = 'string'
        and pg_catalog.char_length(p_body ->> 'purpose') <= 80
        and jsonb_typeof(p_body -> 'sealed') = 'boolean'
        and (case when (p_body ->> 'sealed')::boolean
          then p_body ->> 'hidden' in ('gm', 'self')
            and not p_body ? 'total' and not p_body ? 'success'
          else not p_body ? 'hidden'
            and public.game_event_integer(p_body -> 'total')
            and p_body ? 'success' and jsonb_typeof(p_body -> 'success') in ('boolean', 'null')
          end)
      when 'roll_revealed' then
        p_body - 'roll_id' - 'total' - 'success' = '{}'::jsonb
        and (p_body ->> 'roll_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.game_event_integer(p_body -> 'total')
        and p_body ? 'success' and jsonb_typeof(p_body -> 'success') in ('boolean', 'null')
      else false
    end,
    false
  );
$$;

create table public.game_events (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  seq bigint not null check (seq > 0),
  actor_kind text not null check (actor_kind in ('person', 'ai_gm', 'companion')),
  actor_user_id uuid references auth.users (id) on delete cascade,
  actor_seat_id uuid,
  kind text not null check (kind in ('message', 'narration', 'roll', 'roll_revealed')),
  visibility text not null check (visibility in ('all', 'gm', 'person')),
  audience_user_id uuid references auth.users (id) on delete cascade,
  body jsonb not null,
  request_key uuid,
  created_at timestamptz not null default now(),
  primary key (campaign_id, seq),
  check (
    (actor_kind = 'person' and actor_user_id is not null and actor_seat_id is null)
    or (actor_kind = 'companion' and actor_user_id is null and actor_seat_id is not null)
    or (actor_kind = 'ai_gm' and actor_user_id is null and actor_seat_id is null)
  ),
  check ((visibility = 'person') = (audience_user_id is not null)),
  check (public.game_event_body_ok(kind, body))
);

create unique index game_events_request_key_idx
  on public.game_events (campaign_id, request_key) where request_key is not null;
create unique index game_events_one_reveal_idx
  on public.game_events (campaign_id, (body ->> 'roll_id')) where kind = 'roll_revealed';
create index game_events_actor_idx on public.game_events (actor_user_id, created_at desc)
  where actor_user_id is not null;
create index game_events_audience_idx on public.game_events (audience_user_id)
  where audience_user_id is not null;

alter table public.game_events enable row level security;

revoke all on public.game_events from public, anon, authenticated;
-- No `request_key`: it is the server's, and a person who knew another's could ask for their event.
grant select (campaign_id, seq, actor_kind, actor_user_id, actor_seat_id, kind, visibility, body, created_at)
  on public.game_events to authenticated;

-- A member reads what is for everyone, what is for the gms if they are one, what is addressed to
-- them, and what they wrote themselves.
create policy game_events_select_member on public.game_events
  for select to authenticated
  using (
    campaign_id in (select public.my_campaign_ids())
    and (
      visibility = 'all'
      or actor_user_id = (select auth.uid())
      or audience_user_id = (select auth.uid())
      or (visibility = 'gm' and public.is_campaign_gm(campaign_id))
    )
  );

create function public.game_events_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A row leaves only when what it hangs from is already gone: the cascade of its campaign or of
  -- an account (its author's or its addressee's).
  if tg_op = 'DELETE'
    and (
      not exists (select 1 from public.campaigns c where c.id = old.campaign_id)
      or (old.actor_user_id is not null
        and not exists (select 1 from auth.users u where u.id = old.actor_user_id))
      or (old.audience_user_id is not null
        and not exists (select 1 from auth.users u where u.id = old.audience_user_id))
    )
  then
    return old;
  end if;
  raise exception 'the record of the game only grows' using errcode = '42501';
end;
$$;

revoke execute on function public.game_events_append_only() from public, anon, authenticated;

create trigger game_events_append_only
  before update or delete on public.game_events
  for each row execute function public.game_events_append_only();

create trigger game_events_no_truncate
  before truncate on public.game_events
  for each statement execute function public.game_events_append_only();

-- The only way in. The Edge Function calls it with the service role after it has decided who acts.
-- It numbers the event under a lock per campaign, so `seq` grows by one with no gaps; repeating a
-- request key gives back the first event and writes nothing.
create function public.append_game_event(
  p_campaign uuid,
  p_actor_kind text,
  p_actor_user uuid,
  p_actor_seat uuid,
  p_kind text,
  p_visibility text,
  p_audience uuid,
  p_body jsonb,
  p_request_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_ public.game_events;
  next_seq bigint;
begin
  if p_actor_kind = 'person' and not exists (
    select 1 from public.campaign_members m
    where m.campaign_id = p_campaign and m.user_id = p_actor_user
  ) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if p_actor_kind = 'companion' and not exists (
    select 1 from public.campaign_seats s where s.id = p_actor_seat and s.campaign_id = p_campaign
  ) then
    raise exception 'not a seat of this table' using errcode = '42501';
  end if;
  if p_audience is not null and not exists (
    select 1 from public.campaign_members m
    where m.campaign_id = p_campaign and m.user_id = p_audience
  ) then
    raise exception 'the addressee is not a member' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  if p_request_key is not null then
    select * into row_ from public.game_events e
    where e.campaign_id = p_campaign and e.request_key = p_request_key;
    if found then
      -- A key is the first writer's: anyone else who sends it, or another kind of event, is refused.
      if row_.actor_kind <> p_actor_kind
        or row_.actor_user_id is distinct from p_actor_user
        or row_.actor_seat_id is distinct from p_actor_seat
        or row_.kind <> p_kind
      then
        raise exception 'that key belongs to another event' using errcode = '42501';
      end if;
      return jsonb_build_object(
        'seq', row_.seq, 'actor_kind', row_.actor_kind, 'actor_user_id', row_.actor_user_id,
        'actor_seat_id', row_.actor_seat_id, 'kind', row_.kind, 'visibility', row_.visibility,
        'body', row_.body, 'created_at', row_.created_at
      );
    end if;
  end if;
  if p_kind = 'roll_revealed' then
    select * into row_ from public.game_events e
    where e.campaign_id = p_campaign and e.kind = 'roll_revealed'
      and e.body ->> 'roll_id' = p_body ->> 'roll_id';
    if found then
      return jsonb_build_object(
        'seq', row_.seq, 'actor_kind', row_.actor_kind, 'actor_user_id', row_.actor_user_id,
        'actor_seat_id', row_.actor_seat_id, 'kind', row_.kind, 'visibility', row_.visibility,
        'body', row_.body, 'created_at', row_.created_at
      );
    end if;
  end if;
  if p_actor_kind = 'person' and p_kind = 'message' and (
    select count(*) from public.game_events e
    where e.actor_user_id = p_actor_user and e.kind = 'message'
      and e.created_at > now() - interval '1 day'
  ) >= 1000 then
    raise exception 'too many messages per day' using errcode = 'BD002';
  end if;
  if p_actor_kind = 'person' and p_kind = 'message' and (
    select count(*) from public.game_events e
    where e.actor_user_id = p_actor_user and e.kind = 'message'
      and e.created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'too many messages per minute' using errcode = '53400';
  end if;

  insert into public.game_event_counters as c (campaign_id, last_seq)
  values (p_campaign, 1)
  on conflict (campaign_id) do update set last_seq = c.last_seq + 1
  returning c.last_seq into next_seq;
  if next_seq > 200000 then
    raise exception 'event limit reached' using errcode = '54000';
  end if;

  insert into public.game_events (
    campaign_id, seq, actor_kind, actor_user_id, actor_seat_id, kind, visibility, audience_user_id,
    body, request_key
  )
  values (
    p_campaign, next_seq, p_actor_kind, p_actor_user, p_actor_seat, p_kind, p_visibility, p_audience,
    p_body, p_request_key
  )
  returning * into row_;
  return jsonb_build_object(
    'seq', row_.seq, 'actor_kind', row_.actor_kind, 'actor_user_id', row_.actor_user_id,
    'actor_seat_id', row_.actor_seat_id, 'kind', row_.kind, 'visibility', row_.visibility,
    'body', row_.body, 'created_at', row_.created_at
  );
end;
$$;

revoke execute on function public.append_game_event(
  uuid, text, uuid, uuid, text, text, uuid, jsonb, uuid
) from public, anon, authenticated;
grant execute on function public.append_game_event(
  uuid, text, uuid, uuid, text, text, uuid, jsonb, uuid
) to service_role;

-- What the caller wrote, or was addressed to alone, for the export of their data.
create function public.export_game_events()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'campaign_id', e.campaign_id, 'seq', e.seq, 'actor_kind', e.actor_kind,
        'actor_user_id', e.actor_user_id, 'kind', e.kind, 'visibility', e.visibility,
        'audience_user_id', e.audience_user_id, 'body', e.body, 'created_at', e.created_at
      )
      order by e.created_at, e.campaign_id, e.seq
    ),
    '[]'::jsonb
  )
  from public.game_events e
  where e.actor_user_id = (select auth.uid()) or e.audience_user_id = (select auth.uid());
$$;

revoke execute on function public.export_game_events() from public, anon;
grant execute on function public.export_game_events() to authenticated;
