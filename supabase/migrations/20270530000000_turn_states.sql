-- The turn of the table (F3). Outside combat a round goes: the players say what they do, the game
-- master answers, each AI companion acts once, and the table is back with the players. The state of
-- that round lives here, one row for each campaign, so every screen sees the same round and any open
-- screen can drive it. The AI never runs inside a request that outlives a step: a step (the game
-- master's answer, or one companion's turn) is leased, done, and finished or failed, each in its own
-- request, and the lease keeps two screens from doing the same step.
--
-- Every function that changes the state takes the advisory lock of the record of the campaign first
-- (the one `append_game_event` takes) and the row of `turn_states` after it, always in that order.
-- Nobody writes the table directly.

-- A line of speech: who says it (a token of the board), the name the table knows them by, and what
-- they say. It is the one block of speech of the game master, of a companion and of an approved
-- proposal. A new kind is safe for a reader that skips the kinds it does not know.
create or replace function public.game_event_body_ok(p_kind text, p_body jsonb)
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
      when 'speech' then
        p_body - 'token_id' - 'name' - 'text' = '{}'::jsonb
        and (p_body ->> 'token_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and jsonb_typeof(p_body -> 'name') = 'string'
        and pg_catalog.char_length(p_body ->> 'name') between 1 and 80
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 400
      else false
    end,
    false
  );
$$;

alter table public.game_events drop constraint game_events_kind_check;
alter table public.game_events add constraint game_events_kind_check
  check (kind in ('message', 'narration', 'roll', 'roll_revealed', 'speech'));

alter table public.table_notices drop constraint table_notices_kind_check;
alter table public.table_notices add constraint table_notices_kind_check
  check (kind in ('board', 'boards', 'rolls', 'seats', 'narrations', 'events', 'turn'));

create table public.turn_states (
  campaign_id uuid primary key references public.campaigns (id) on delete cascade,
  round bigint not null default 0 check (round >= 0),
  phase text not null default 'players' check (phase in ('players', 'gm', 'companions')),
  -- Who answers for the game master: the AI, a person reviewing the copilot's proposal, or a person.
  gm_step text check (gm_step in ('ai', 'review', 'person')),
  proposal_id uuid references public.gm_proposals (id) on delete set null,
  opened_by uuid references auth.users (id) on delete set null,
  opened_seq bigint check (opened_seq > 0),
  -- The last event the answer of the game master covers, fixed when the step is claimed.
  answering_upto bigint check (answering_upto >= 0),
  answered_seq bigint not null default 0 check (answered_seq >= 0),
  -- The position of the last companion that acted in this round; null is none yet.
  companion_after int check (companion_after >= 0),
  acting_seat_id uuid references public.campaign_seats (id) on delete set null,
  attempts smallint not null default 0 check (attempts between 0 and 3),
  retry_at timestamptz,
  last_error text check (
    last_error in ('unavailable', 'timeout', 'invalid_reply', 'out_of_budget', 'no_board', 'not_configured')
  ),
  busy_until timestamptz,
  lease_id uuid,
  updated_at timestamptz not null default now(),
  check ((phase = 'gm') = (gm_step is not null)),
  check ((busy_until is null) = (lease_id is null))
);

create index turn_states_proposal_id_idx on public.turn_states (proposal_id) where proposal_id is not null;
create index turn_states_opened_by_idx on public.turn_states (opened_by) where opened_by is not null;
create index turn_states_acting_seat_id_idx on public.turn_states (acting_seat_id) where acting_seat_id is not null;

alter table public.turn_states enable row level security;
revoke all on public.turn_states from public, anon, authenticated;
-- Not the lease (only the server may hold it), nor the proposal (only the gm reads those) nor what the
-- answer covers.
grant select (
  campaign_id, round, phase, gm_step, opened_by, opened_seq, answered_seq, companion_after,
  acting_seat_id, attempts, retry_at, last_error, busy_until, updated_at
) on public.turn_states to authenticated;

create policy turn_states_select_member on public.turn_states
  for select to authenticated
  using (campaign_id in (select public.my_campaign_ids()));

create function public.table_notice_turn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.table_notice(new.campaign_id, 'turn', new.campaign_id, 1);
  return null;
end;
$$;

revoke execute on function public.table_notice_turn() from public, anon, authenticated;

create trigger table_notice_turn
  after insert or update on public.turn_states
  for each row execute function public.table_notice_turn();

-- Internal helpers. Nobody but the functions below runs them.

-- The only way to the row: the lock of the record first, then the row, and the row is made if the
-- campaign has none yet. Everything that changes the turn goes through it, so the order never varies.
create function public.turn_state_lock(p_campaign uuid)
returns public.turn_states
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
begin
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  insert into public.turn_states (campaign_id)
  select c.id from public.campaigns c where c.id = p_campaign
  on conflict do nothing;
  select * into state from public.turn_states t where t.campaign_id = p_campaign for update;
  return state;
end;
$$;

-- Whether a line of the record starts a round: what a person says or does in character. Out of
-- character never does. With the AI as game master anyone does; otherwise the game master, who is
-- the one who answers, does not.
create function public.turn_opens_round(p_campaign uuid, p_user uuid, p_kind text, p_body jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_kind = 'message'
    and p_body ->> 'style' in ('action', 'speech')
    and (
      exists (select 1 from public.campaigns c where c.id = p_campaign and c.gm_mode = 'ia')
      or not exists (
        select 1 from public.campaign_members m
        where m.campaign_id = p_campaign and m.user_id = p_user and m.role = 'gm'
      )
    );
$$;

-- A round begins, answered by whoever the mode of the table says.
create function public.turn_start_round(p_campaign uuid, p_user uuid, p_seq bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.turn_state_lock(p_campaign);
  update public.turn_states t set
    round = t.round + 1,
    phase = 'gm',
    gm_step = case when c.gm_mode = 'humano' then 'person' else 'ai' end,
    proposal_id = null,
    opened_by = p_user,
    opened_seq = p_seq,
    answering_upto = null,
    companion_after = null,
    acting_seat_id = null,
    attempts = 0,
    retry_at = null,
    last_error = null,
    busy_until = null,
    lease_id = null,
    updated_at = now()
  from public.campaigns c
  where t.campaign_id = p_campaign and c.id = p_campaign;
end;
$$;

-- The next AI companion after a position: a seat of the AI with a character, in seat order.
create function public.turn_next_companion(p_campaign uuid, p_after int)
returns public.campaign_seats
language sql
stable
security definer
set search_path = ''
as $$
  select s.* from public.campaign_seats s
  where s.campaign_id = p_campaign and s.controller = 'ai' and s.position > coalesce(p_after, 0)
    and exists (select 1 from public.seat_characters sc where sc.seat_id = s.id)
  order by s.position
  limit 1;
$$;

-- The round has run its course: the table goes back to the players, or, if someone spoke while it
-- ran and nobody answered, the next round starts at once.
create function public.turn_settle(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  pending record;
begin
  if state.campaign_id is null or state.phase <> 'companions' then
    return;
  end if;
  select e.seq, e.actor_user_id into pending
  from public.game_events e
  where e.campaign_id = p_campaign and e.seq > state.answered_seq and e.actor_kind = 'person'
    and public.turn_opens_round(p_campaign, e.actor_user_id, e.kind, e.body)
  order by e.seq
  limit 1;
  if found then
    perform public.turn_start_round(p_campaign, pending.actor_user_id, pending.seq);
  else
    update public.turn_states set
      phase = 'players', gm_step = null, proposal_id = null, companion_after = null,
      acting_seat_id = null, attempts = 0, retry_at = null, last_error = null,
      busy_until = null, lease_id = null, answering_upto = null, updated_at = now()
    where campaign_id = p_campaign;
  end if;
end;
$$;

-- Settles at once if no companion is left to act in this round.
create function public.turn_continue(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
begin
  if (public.turn_next_companion(p_campaign, state.companion_after)).id is null then
    perform public.turn_settle(p_campaign);
  end if;
end;
$$;

-- The game master has answered: the companions have their turn.
create function public.turn_enter_companions(p_campaign uuid, p_answered bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.turn_state_lock(p_campaign);
  update public.turn_states set
    phase = 'companions', gm_step = null, proposal_id = null,
    answered_seq = greatest(answered_seq, p_answered),
    companion_after = null, acting_seat_id = null, attempts = 0, retry_at = null,
    last_error = null, busy_until = null, lease_id = null, answering_upto = null, updated_at = now()
  where campaign_id = p_campaign;
  perform public.turn_continue(p_campaign);
end;
$$;

-- A step has failed. A failure that may pass is tried again, after 10 seconds and then after 30, up
-- to three attempts; one that cannot pass is not. When the attempts are over the game master's step
-- gives the table back to the players, with the error to show, and a companion is skipped.
create function public.turn_record_failure(p_campaign uuid, p_error text, p_retryable boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  failed int := state.attempts + 1;
  skipped int;
begin
  if p_retryable and p_error not in ('out_of_budget', 'no_board', 'not_configured') and failed < 3 then
    update public.turn_states set
      attempts = failed, last_error = p_error,
      retry_at = now() + case failed when 1 then interval '10 seconds' else interval '30 seconds' end,
      busy_until = null, lease_id = null,
      answering_upto = case when state.phase = 'gm' then null else state.answering_upto end,
      updated_at = now()
    where campaign_id = p_campaign;
  elsif state.phase = 'gm' then
    update public.turn_states set
      phase = 'players', gm_step = null, proposal_id = null, last_error = p_error, attempts = 0,
      retry_at = null, busy_until = null, lease_id = null, answering_upto = null, updated_at = now()
    where campaign_id = p_campaign;
  else
    select coalesce(
      (select s.position from public.campaign_seats s where s.id = state.acting_seat_id),
      (public.turn_next_companion(p_campaign, state.companion_after)).position
    ) into skipped;
    update public.turn_states set
      companion_after = coalesce(skipped, state.companion_after), acting_seat_id = null,
      attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
      updated_at = now()
    where campaign_id = p_campaign;
    perform public.turn_continue(p_campaign);
  end if;
end;
$$;

-- Opens a round when a person speaks or acts in character and the table is with the players. A
-- round that has begun already covers what is said until the game master's step is claimed; what is
-- said later is picked up when the round ends. Says whether it opened one.
create function public.turn_open(p_campaign uuid, p_user uuid, p_seq bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
begin
  if state.campaign_id is null or state.phase <> 'players' then
    return false;
  end if;
  perform public.turn_start_round(p_campaign, p_user, p_seq);
  return true;
end;
$$;

-- The server asks for the next step to do. It gets a lease on it, or nothing if there is nothing to
-- do, someone else holds it, or it waits for a retry. A lease that ran out was a step that never
-- came back: it counts as a failed attempt. Says {step: 'gm' | 'companion', round, lease_id,
-- attempt, owner_id, gm_mode, answering_upto (the gm), seat_id (the companion)}.
create function public.claim_turn_step(p_campaign uuid, p_lease_seconds int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
  campaign public.campaigns;
  seat public.campaign_seats;
  lease uuid := gen_random_uuid();
  upto bigint;
begin
  if p_lease_seconds is null or p_lease_seconds not between 1 and 600 then
    raise exception 'a lease lasts from 1 second to 10 minutes' using errcode = '22023';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null then
    return null;
  end if;
  if state.busy_until is not null and state.busy_until <= now() then
    perform public.turn_record_failure(p_campaign, 'timeout', true);
    state := public.turn_state_lock(p_campaign);
  end if;
  if state.busy_until is not null or state.retry_at > now()
    or state.phase = 'players' or state.gm_step in ('review', 'person')
  then
    return null;
  end if;
  select * into campaign from public.campaigns c where c.id = p_campaign;

  if state.phase = 'gm' then
    if campaign.gm_mode = 'humano' then
      update public.turn_states set gm_step = 'person', attempts = 0, retry_at = null, updated_at = now()
      where campaign_id = p_campaign;
      return null;
    end if;
    select coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
      into upto;
    update public.turn_states set
      answering_upto = upto, busy_until = now() + make_interval(secs => p_lease_seconds),
      lease_id = lease, updated_at = now()
    where campaign_id = p_campaign;
    return jsonb_build_object(
      'step', 'gm', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
      'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'answering_upto', upto
    );
  end if;

  seat := public.turn_next_companion(p_campaign, state.companion_after);
  if seat.id is null then
    perform public.turn_settle(p_campaign);
    return null;
  end if;
  update public.turn_states set
    acting_seat_id = seat.id, busy_until = now() + make_interval(secs => p_lease_seconds),
    lease_id = lease, updated_at = now()
  where campaign_id = p_campaign;
  return jsonb_build_object(
    'step', 'companion', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
    'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'seat_id', seat.id
  );
end;
$$;

-- The step is done. The events it made go into the record, in order and in the same transaction that
-- moves the round on, as the AI game master's or as the acting companion's, never as anyone else's.
-- The copilot's step brings a proposal instead and no events: the round waits for the game master's
-- review, and keeps what the proposal covered (`answering_upto`), so what is said meanwhile stays unanswered. A lease that is not the one held (it ran out and the step was tried again) changes
-- nothing. Says {round, phase, gm_step, appended}.
create function public.finish_turn_step(p_campaign uuid, p_lease uuid, p_events jsonb, p_proposal uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
  events jsonb := coalesce(p_events, '[]'::jsonb);
  e jsonb;
  seat_position int;
  appended int := 0;
begin
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or p_lease is null or state.lease_id is distinct from p_lease then
    return null;
  end if;
  if jsonb_typeof(events) <> 'array' or jsonb_array_length(events) > 100 then
    raise exception 'the events of a step are a list of at most 100' using errcode = '22023';
  end if;
  if p_proposal is not null and (state.phase <> 'gm' or jsonb_array_length(events) > 0 or not exists (
    select 1 from public.gm_proposals g
    where g.id = p_proposal and g.campaign_id = p_campaign and g.status = 'pending'
  )) then
    raise exception 'a proposal is the whole answer of a step of the game master' using errcode = '22023';
  end if;

  for e in select x from jsonb_array_elements(events) x loop
    if jsonb_typeof(e) <> 'object'
      or e - 'actor_kind' - 'actor_seat_id' - 'kind' - 'visibility' - 'audience_user_id' - 'body' <> '{}'::jsonb
      or e ->> 'kind' not in ('narration', 'speech', 'roll')
      or (state.phase = 'gm' and (e ->> 'actor_kind' is distinct from 'ai_gm' or e ? 'actor_seat_id'))
      or (state.phase = 'companions' and (
        e ->> 'actor_kind' is distinct from 'companion'
        or e ->> 'actor_seat_id' is distinct from state.acting_seat_id::text
      ))
    then
      raise exception 'an event that is not of this step' using errcode = '22023';
    end if;
    perform public.append_game_event(
      p_campaign, e ->> 'actor_kind', null, (e ->> 'actor_seat_id')::uuid, e ->> 'kind',
      e ->> 'visibility', (e ->> 'audience_user_id')::uuid, e -> 'body', null
    );
    appended := appended + 1;
  end loop;

  if state.phase = 'gm' and p_proposal is not null then
    update public.turn_states set
      gm_step = 'review', proposal_id = p_proposal, attempts = 0, retry_at = null,
      last_error = null, busy_until = null, lease_id = null, updated_at = now()
    where campaign_id = p_campaign;
  elsif state.phase = 'gm' then
    perform public.turn_enter_companions(p_campaign, state.answering_upto);
  else
    select s.position into seat_position from public.campaign_seats s where s.id = state.acting_seat_id;
    update public.turn_states set
      companion_after = coalesce(seat_position, companion_after), acting_seat_id = null,
      attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
      updated_at = now()
    where campaign_id = p_campaign;
    perform public.turn_continue(p_campaign);
  end if;

  select * into state from public.turn_states t where t.campaign_id = p_campaign;
  return jsonb_build_object(
    'round', state.round, 'phase', state.phase, 'gm_step', state.gm_step, 'appended', appended
  );
end;
$$;

-- The step has failed. `p_error` is one of the errors the row can keep; a failure that cannot pass
-- (`out_of_budget`, `no_board`, `not_configured`) is never retried, whatever `p_retryable` says. A
-- lease that is not the one held changes nothing. Says {round, phase, gm_step, attempts, retry_at,
-- last_error}.
create function public.fail_turn_step(p_campaign uuid, p_lease uuid, p_error text, p_retryable boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
begin
  if p_error is null or p_error not in
    ('unavailable', 'timeout', 'invalid_reply', 'out_of_budget', 'no_board', 'not_configured')
  then
    raise exception 'not an error of a step' using errcode = '22023';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or p_lease is null or state.lease_id is distinct from p_lease then
    return null;
  end if;
  perform public.turn_record_failure(p_campaign, p_error, coalesce(p_retryable, false));
  select * into state from public.turn_states t where t.campaign_id = p_campaign;
  return jsonb_build_object(
    'round', state.round, 'phase', state.phase, 'gm_step', state.gm_step, 'attempts', state.attempts,
    'retry_at', state.retry_at, 'last_error', state.last_error
  );
end;
$$;

-- The game master of the table says they have answered, in the round they were answering: what was
-- said until now is answered and the companions go on. False if that round is no longer the one
-- waiting for them.
create function public.end_gm_answer(p_campaign uuid, p_round bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table ends their answer' using errcode = '42501';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or state.phase <> 'gm' or state.gm_step <> 'person'
    or state.round is distinct from p_round
  then
    return false;
  end if;
  perform public.turn_enter_companions(
    p_campaign,
    coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
  );
  return true;
end;
$$;

-- Anyone at the table asks again after the game master's answer failed: the round opens anew, over
-- what is still unanswered. False if there is nothing to retry.
create function public.retry_turn(p_campaign uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
begin
  if p_campaign is null or not public.is_campaign_member(p_campaign) then
    raise exception 'only the members of a table retry its turn' using errcode = '42501';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or state.phase <> 'players' or state.last_error is null then
    return false;
  end if;
  perform public.turn_start_round(
    p_campaign, (select auth.uid()),
    coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 1)
  );
  return true;
end;
$$;

revoke execute on function
  public.turn_state_lock(uuid),
  public.turn_opens_round(uuid, uuid, text, jsonb),
  public.turn_start_round(uuid, uuid, bigint),
  public.turn_next_companion(uuid, int),
  public.turn_settle(uuid),
  public.turn_continue(uuid),
  public.turn_enter_companions(uuid, bigint),
  public.turn_record_failure(uuid, text, boolean),
  public.turn_open(uuid, uuid, bigint),
  public.claim_turn_step(uuid, int),
  public.finish_turn_step(uuid, uuid, jsonb, uuid),
  public.fail_turn_step(uuid, uuid, text, boolean),
  public.end_gm_answer(uuid, bigint),
  public.retry_turn(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.claim_turn_step(uuid, int),
  public.finish_turn_step(uuid, uuid, jsonb, uuid),
  public.fail_turn_step(uuid, uuid, text, boolean)
  to service_role;
grant execute on function public.end_gm_answer(uuid, bigint), public.retry_turn(uuid)
  to authenticated;
