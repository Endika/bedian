-- The sessions of a campaign (F7). A session is a stretch of play the game master opens and closes; the
-- record keeps the lines of both ends (kind `session`) and the table keeps what the sessions are: when
-- they began and ended, which stretch of the record they cover (`from_seq` to `to_seq`, both lines
-- included) and the two summaries of what happened, written later by the server: `summary`, for the
-- group, made only from what the group saw, and `summary_gm`, for the game master, made from everything.
-- Nothing is lost by playing outside a session: events keep being written, they just belong to none.
--
-- `summary_gm` can hold secrets, so it has no column grant: no `select`, `select *`, join or API call
-- from the browser returns it, whoever asks, the owner of a table who plays in it included. The game
-- master asks for it by name (`game_session_gm_summary`) and the export gives it to the one who runs the table.
-- The notice of the table (`table_notices`, kind `sessions`) says only that something changed.

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  number int not null check (number >= 1),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  from_seq bigint not null check (from_seq >= 1),
  to_seq bigint,
  summary text check (char_length(summary) <= 8000),
  summary_gm text check (char_length(summary_gm) <= 8000),
  -- `none` while it is open or nobody has asked for one; `pending` from the moment it closes.
  summary_state text not null default 'none' check (summary_state in ('none', 'pending', 'ready', 'failed')),
  unique (campaign_id, number),
  check ((ended_at is null) = (to_seq is null)),
  check (to_seq is null or to_seq >= from_seq),
  check (ended_at is not null or summary_state = 'none')
);

-- At most one open session in a campaign, whatever calls at once.
create unique index game_sessions_one_open_idx on public.game_sessions (campaign_id) where ended_at is null;

alter table public.game_sessions enable row level security;
revoke all on public.game_sessions from public, anon, authenticated;
-- Everything but `summary_gm`.
grant select (id, campaign_id, number, started_at, ended_at, from_seq, to_seq, summary, summary_state)
  on public.game_sessions to authenticated;

create policy game_sessions_select_member on public.game_sessions
  for select to authenticated
  using (campaign_id in (select public.my_campaign_ids()));

-- A new kind of line, safe for a reader that skips the kinds it does not know.
create or replace function public.game_event_body_ok(p_kind text, p_body jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_body) = 'object' and case p_kind
      when 'message' then
        p_body - 'style' - 'text' - 'token_id' = '{}'::jsonb
        and p_body ->> 'style' in ('action', 'speech', 'ooc')
        and (not p_body ? 'token_id'
          or (p_body ->> 'token_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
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
      when 'speech' then
        p_body - 'token_id' - 'name' - 'text' = '{}'::jsonb
        and (p_body ->> 'token_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and jsonb_typeof(p_body -> 'name') = 'string'
        and pg_catalog.char_length(p_body ->> 'name') between 1 and 80
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 400
      when 'combat' then
        p_body - 'combat_id' - 'step' - 'round' - 'who' - 'group' - 'reason' - 'twin' = '{}'::jsonb
        and public.game_event_uuid_ok(p_body -> 'combat_id')
        and jsonb_typeof(p_body -> 'step') = 'string'
        and p_body ->> 'step' in ('start', 'round', 'turn', 'end')
        and public.game_event_int_between(p_body -> 'round', 1, 10000)
        and (not p_body ? 'who' or public.game_event_sig_ok(p_body -> 'who'))
        and (not p_body ? 'group' or public.game_event_int_between(p_body -> 'group', 1, 100))
        and (not p_body ? 'reason'
          or (jsonb_typeof(p_body -> 'reason') = 'string' and p_body ->> 'reason' in ('gm', 'no_foes')))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'combat_roll' then
        p_body - 'roll_id' - 'what' - 'who' - 'spec' - 'total' - 'natural' - 'label' - 'target' - 'against'
          - 'outcome' - 'range' - 'damage' - 'surprised' - 'group' - 'twin' = '{}'::jsonb
        and public.game_event_uuid_ok(p_body -> 'roll_id')
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in ('initiative', 'attack', 'save', 'death_save', 'check')
        and p_body ? 'who' and public.game_event_sig_ok(p_body -> 'who')
        and public.game_event_text_ok(p_body -> 'spec', 1, 64)
        and public.game_event_int_between(p_body -> 'total', -10000, 10000)
        and (not p_body ? 'natural' or public.game_event_int_between(p_body -> 'natural', 0, 1000))
        and (not p_body ? 'label' or public.game_event_text_ok(p_body -> 'label', 1, 80))
        and (not p_body ? 'target' or public.game_event_sig_ok(p_body -> 'target'))
        and (not p_body ? 'against' or public.game_event_int_between(p_body -> 'against', -100, 1000))
        and (not p_body ? 'outcome'
          or (jsonb_typeof(p_body -> 'outcome') = 'string'
            and p_body ->> 'outcome' in ('hit', 'miss', 'crit', 'success', 'failure')))
        and (not p_body ? 'range'
          or (jsonb_typeof(p_body -> 'range') = 'string' and p_body ->> 'range' in ('melee', 'ranged')))
        and (not p_body ? 'damage'
          or (
            jsonb_typeof(p_body -> 'damage') = 'object'
            and (p_body -> 'damage') - 'roll_id' - 'spec' - 'total' - 'damage_type_id' = '{}'::jsonb
            and public.game_event_uuid_ok(p_body -> 'damage' -> 'roll_id')
            and public.game_event_text_ok(p_body -> 'damage' -> 'spec', 1, 64)
            and public.game_event_int_between(p_body -> 'damage' -> 'total', -10000, 10000)
            and public.game_event_slug_ok(p_body -> 'damage' -> 'damage_type_id')
          ))
        and (not p_body ? 'surprised' or jsonb_typeof(p_body -> 'surprised') = 'boolean')
        and (not p_body ? 'group' or public.game_event_int_between(p_body -> 'group', 1, 100))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'combat_effect' then
        p_body - 'what' - 'who' - 'by' - 'amount' - 'damage_type_id' - 'condition_id' - 'action_id' - 'twin'
          = '{}'::jsonb
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in (
          'damage', 'heal', 'down', 'dying', 'stable', 'dead', 'condition_on', 'condition_off', 'action'
        )
        and p_body ? 'who' and public.game_event_sig_ok(p_body -> 'who')
        and (not p_body ? 'by' or public.game_event_sig_ok(p_body -> 'by'))
        and (not p_body ? 'amount' or public.game_event_int_between(p_body -> 'amount', 0, 100000))
        and (not p_body ? 'damage_type_id' or public.game_event_slug_ok(p_body -> 'damage_type_id'))
        and (not p_body ? 'condition_id' or public.game_event_slug_ok(p_body -> 'condition_id'))
        and (not p_body ? 'action_id'
          or (jsonb_typeof(p_body -> 'action_id') = 'string'
            and p_body ->> 'action_id' in ('dash', 'disengage', 'dodge')))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'session' then
        p_body - 'step' - 'number' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'step') = 'string'
        and p_body ->> 'step' in ('start', 'end')
        and public.game_event_int_between(p_body -> 'number', 1, 100000)
      else false
    end,
    false
  );
$$;

alter table public.game_events drop constraint game_events_kind_check;
alter table public.game_events add constraint game_events_kind_check
  check (kind in (
    'message', 'narration', 'roll', 'roll_revealed', 'speech', 'combat', 'combat_roll', 'combat_effect', 'session'
  ));

alter table public.table_notices drop constraint table_notices_kind_check;
alter table public.table_notices add constraint table_notices_kind_check
  check (kind in ('board', 'boards', 'rolls', 'seats', 'narrations', 'events', 'turn', 'combat', 'sessions'));

create function public.table_notice_sessions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.table_notice(new.campaign_id, 'sessions', new.campaign_id, 1);
  return null;
end;
$$;

revoke execute on function public.table_notice_sessions() from public, anon, authenticated;

create trigger table_notice_sessions
  after insert or update on public.game_sessions
  for each row execute function public.table_notice_sessions();

-- A session as the functions below answer with it: never `summary_gm`.
create function public.game_session_json(p_session public.game_sessions)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_session.id, 'campaign_id', p_session.campaign_id, 'number', p_session.number,
    'started_at', p_session.started_at, 'ended_at', p_session.ended_at, 'from_seq', p_session.from_seq,
    'to_seq', p_session.to_seq, 'summary', p_session.summary, 'summary_state', p_session.summary_state
  );
$$;

revoke execute on function public.game_session_json(public.game_sessions) from public, anon, authenticated;

-- Opens the session of a campaign, for the game master who is signed in: nobody else, the service role
-- (which has no person) included. It takes the lock of the record first, the one `append_game_event` takes,
-- so two calls at once give one session. With one open it answers that one and writes nothing. The line
-- that starts it is for everyone. Answers `{changed, session}`.
create function public.session_start(p_campaign uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  open_ public.game_sessions;
  next_number int;
  line jsonb;
begin
  if caller is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table runs its sessions' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  select * into open_ from public.game_sessions s where s.campaign_id = p_campaign and s.ended_at is null;
  if found then
    return jsonb_build_object('changed', false, 'session', public.game_session_json(open_));
  end if;
  select coalesce(max(s.number), 0) + 1 into next_number
  from public.game_sessions s where s.campaign_id = p_campaign;
  line := public.append_game_event(
    p_campaign, 'person', caller, null, 'session', 'all', null,
    jsonb_build_object('step', 'start', 'number', next_number), null
  );
  insert into public.game_sessions (campaign_id, number, from_seq)
  values (p_campaign, next_number, (line ->> 'seq')::bigint)
  returning * into open_;
  return jsonb_build_object('changed', true, 'session', public.game_session_json(open_));
end;
$$;

-- Closes the open session of a campaign, with the same lock and the same caller. With none open it says
-- so (`{changed: false, session: null}`) and changes nothing. A combat that is on stays as it is. The
-- summaries wait (`pending`) for the server to write them.
create function public.session_end(p_campaign uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  open_ public.game_sessions;
  line jsonb;
begin
  if caller is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table runs its sessions' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  select * into open_ from public.game_sessions s where s.campaign_id = p_campaign and s.ended_at is null;
  if not found then
    return jsonb_build_object('changed', false, 'session', null);
  end if;
  line := public.append_game_event(
    p_campaign, 'person', caller, null, 'session', 'all', null,
    jsonb_build_object('step', 'end', 'number', open_.number), null
  );
  update public.game_sessions s set
    ended_at = now(), to_seq = (line ->> 'seq')::bigint, summary_state = 'pending'
  where s.id = open_.id
  returning * into open_;
  return jsonb_build_object('changed', true, 'session', public.game_session_json(open_));
end;
$$;

-- What the game master asked for by name: the summary for the game master of one session, null if there is
-- none or it is not written yet. Nobody else gets it, and a table that is run by the AI still has its
-- game master here: the person who made it.
create function public.game_session_gm_summary(p_campaign uuid, p_number int)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table reads its summaries for the gm' using errcode = '42501';
  end if;
  return (
    select s.summary_gm from public.game_sessions s where s.campaign_id = p_campaign and s.number = p_number
  );
end;
$$;

-- The sessions of the tables the caller runs, with both summaries, for the export of their data. A player
-- gets none: what the sessions say of them is in the record they already export.
create function public.export_game_sessions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      public.game_session_json(s) || jsonb_build_object('summary_gm', s.summary_gm)
      order by s.campaign_id, s.number
    ),
    '[]'::jsonb
  )
  from public.game_sessions s
  where s.campaign_id in (
    select m.campaign_id from public.campaign_members m
    where m.user_id = (select auth.uid()) and m.role = 'gm'
  );
$$;

revoke execute on function public.session_start(uuid), public.session_end(uuid),
  public.game_session_gm_summary(uuid, int), public.export_game_sessions() from public, anon;
grant execute on function public.session_start(uuid), public.session_end(uuid),
  public.game_session_gm_summary(uuid, int), public.export_game_sessions() to authenticated;
