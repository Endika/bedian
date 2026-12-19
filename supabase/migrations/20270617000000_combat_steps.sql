-- The AI plays the turns of a combat. `claim_turn_step` hands out a step of a combat, with the combat it
-- belongs to and what kind of step it is: `foe` (the game master plays a slot of its own), `answer` (the game
-- master answers what the person in turn did), `companion` (an AI companion plays its slot) or `close` (the
-- turn is over and only has to be passed on: no model is called). `finish_turn_step`, `fail_turn_step` (through
-- `turn_record_failure`), `end_gm_answer` and `approve_gm_proposal` know them. Outside a combat nothing changes.
-- Each function starts from its latest definition: `claim_turn_step` from 20270614000000, `finish_turn_step`,
-- `turn_record_failure` and `end_gm_answer` from 20270530000000, `approve_gm_proposal` from 20270607000000.
-- `discard_gm_proposal` (20270531000000) already leaves the answer to the person, in a combat too.

-- The combat a step was claimed in and its kind, kept with the lease so that the step finishes the way it began,
-- even if the combat it began in is over, or began, while it ran. No foreign key: it must outlive the combat.
alter table public.turn_states
  add column step_combat_id uuid,
  add column step_kind text check (step_kind in ('foe', 'answer', 'companion', 'close')),
  add check ((step_combat_id is null) = (step_kind is null));

-- Internal helpers. Nobody but the functions below runs them.

-- Who owns a slot: the same order `combat_enter_turn` hands the table out in. Null if nobody is left in it.
create function public.combat_slot_controller(p_combat uuid, p_position int)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select k.controller from public.combatants k
  where k.combat_id = p_combat and k.position = p_position
  order by (k.controller = 'player') desc, (k.controller = 'companion') desc, k.token_id
  limit 1;
$$;

-- What the step of this turn is, by the slot's owner and not by how the round was opened: `close` if the turn
-- is done or nobody is left in the slot, `companion` in the phase of the companions, and in the phase of the
-- game master `foe` for a slot of its own and `answer` for one of the players. Null if nobody acts.
create function public.combat_step_kind(p_state public.turn_states, p_combat public.combats)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_combat.turn_done or s.controller is null then 'close'
    when p_state.phase = 'companions' then 'companion'
    when p_state.phase = 'gm' then case when s.controller = 'gm' then 'foe' else 'answer' end
  end
  from (select public.combat_slot_controller(p_combat.id, p_combat.turn_position) as controller) s;
$$;

-- How a step stands with the combat: `plain` (no combat, F3 as it was), `inside` (the combat it was claimed
-- in is the one on), `entering` (a combat began while it ran, or it began before one, so the combat waits for
-- it to enter its first turn) and `gone` (the combat it was claimed in ended).
create function public.turn_step_mode(p_state public.turn_states)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select case
    when p_state.combat_id is not null and p_state.step_combat_id is distinct from p_state.combat_id then 'entering'
    when p_state.combat_id is not null then 'inside'
    when p_state.step_combat_id is not null then 'gone'
    else 'plain'
  end;
$$;

-- The step is over and nothing else changes: the lease goes, and what counted the tries.
create function public.turn_release_step(p_campaign uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.turn_states set
    attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
    step_combat_id = null, step_kind = null, updated_at = now()
  where campaign_id = p_campaign;
$$;

-- The combat the step belonged to is over: the table is with the players.
create function public.turn_leave_to_players(p_campaign uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.turn_states set
    phase = 'players', gm_step = null, proposal_id = null, companion_after = null, acting_seat_id = null,
    attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null, answering_upto = null,
    step_combat_id = null, step_kind = null, updated_at = now()
  where campaign_id = p_campaign;
$$;

-- What was said until the step claimed is answered.
create function public.turn_mark_answered(p_campaign uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.turn_states set
    answered_seq = greatest(answered_seq, coalesce(answering_upto, 0)), updated_at = now()
  where campaign_id = p_campaign;
$$;

revoke execute on function
  public.combat_slot_controller(uuid, int),
  public.combat_step_kind(public.turn_states, public.combats),
  public.turn_step_mode(public.turn_states),
  public.turn_release_step(uuid),
  public.turn_leave_to_players(uuid),
  public.turn_mark_answered(uuid)
  from public, anon, authenticated, service_role;

-- Handing the table to whoever owns a slot (20270614000000) lets go of the lease, so it lets go of the combat
-- the step was claimed in as well.
create or replace function public.combat_enter_turn(p_combat uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats;
  slot public.combatants;
  mode text;
begin
  select * into c from public.combats where id = p_combat;
  select k.* into slot from public.combatants k
  where k.combat_id = p_combat and k.position = c.turn_position
  order by (k.controller = 'player') desc, (k.controller = 'companion') desc, k.token_id
  limit 1;
  select g.gm_mode into mode from public.campaigns g where g.id = c.campaign_id;
  update public.turn_states set
    round = round + 1,
    phase = case slot.controller when 'player' then 'players' when 'companion' then 'companions' else 'gm' end,
    gm_step = case when slot.controller = 'gm' or slot.controller is null
      then case when mode = 'humano' then 'person' else 'ai' end end,
    acting_seat_id = case when slot.controller = 'companion' then slot.seat_id end,
    proposal_id = null, opened_by = null, opened_seq = null, answering_upto = null, companion_after = null,
    attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
    step_combat_id = null, step_kind = null,
    updated_at = now()
  where campaign_id = c.campaign_id;
end;
$$;

-- The step of a turn of a combat. Says what `claim_turn_step` says, plus `combat: {combat_id, round, position,
-- kind}`; the step of a `close` is `gm` and takes no answering window it keeps.
create function public.claim_combat_step(p_campaign uuid, p_lease_seconds int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  c public.combats := public.combat_lock(state.combat_id);
  campaign public.campaigns;
  kind text;
  lease uuid := gen_random_uuid();
  upto bigint;
  combat jsonb;
begin
  if state.busy_until is not null then
    return null;
  end if;
  kind := public.combat_step_kind(state, c);
  if kind is null or (kind <> 'close' and (state.retry_at > now() or coalesce(state.gm_step in ('review', 'person'), false))) then
    return null;
  end if;
  select * into campaign from public.campaigns g where g.id = p_campaign;
  if kind in ('foe', 'answer') and campaign.gm_mode = 'humano' then
    update public.turn_states set gm_step = 'person', attempts = 0, retry_at = null, updated_at = now()
    where campaign_id = p_campaign;
    return null;
  end if;
  if kind = 'companion' and state.acting_seat_id is null then
    return null;
  end if;
  select coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
    into upto;
  update public.turn_states set
    answering_upto = case when kind in ('foe', 'answer') then upto else answering_upto end,
    busy_until = now() + make_interval(secs => p_lease_seconds), lease_id = lease,
    step_combat_id = c.id, step_kind = kind, updated_at = now()
  where campaign_id = p_campaign;
  combat := jsonb_build_object('combat_id', c.id, 'round', c.round, 'position', c.turn_position, 'kind', kind);
  if kind = 'companion' then
    return jsonb_build_object(
      'step', 'companion', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
      'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'seat_id', state.acting_seat_id,
      'combat', combat
    );
  end if;
  return jsonb_build_object(
    'step', 'gm', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
    'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'answering_upto', upto,
    'combat', combat
  );
end;
$$;

revoke execute on function public.claim_combat_step(uuid, int) from public, anon, authenticated, service_role;

-- A step has failed. As before, except in a combat. A step of the combat is tried again like any other; when
-- its tries are over a `foe` or a `companion` loses the turn (`turn_done`: it only waits to be passed on) and
-- an `answer` gives the turn back to its owner with the error. A `close` has no model to fail: only its lease
-- goes. A step that began before the combat is not tried again (it would begin the combat again): the combat
-- enters its first turn. A step whose combat is over leaves the table with the players.
create or replace function public.turn_record_failure(p_campaign uuid, p_error text, p_retryable boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  failed int := state.attempts + 1;
  skipped int;
  mode text := public.turn_step_mode(state);
  again boolean := p_retryable and p_error not in ('out_of_budget', 'no_board', 'not_configured') and failed < 3;
begin
  if mode = 'entering' then
    perform public.turn_release_step(p_campaign);
    perform public.combat_enter_turn(state.combat_id);
  elsif mode = 'gone' then
    perform public.turn_leave_to_players(p_campaign);
  elsif mode = 'inside' and state.step_kind = 'close' then
    perform public.turn_release_step(p_campaign);
  elsif mode = 'inside' and again then
    update public.turn_states set
      attempts = failed, last_error = p_error,
      retry_at = now() + case failed when 1 then interval '10 seconds' else interval '30 seconds' end,
      busy_until = null, lease_id = null, step_combat_id = null, step_kind = null,
      answering_upto = case when state.phase = 'gm' then null else state.answering_upto end,
      updated_at = now()
    where campaign_id = p_campaign;
  elsif mode = 'inside' and state.step_kind = 'answer' then
    perform public.combat_enter_turn(state.combat_id);
    update public.turn_states set last_error = p_error where campaign_id = p_campaign;
  elsif mode = 'inside' then
    perform public.combat_lock(state.combat_id);
    update public.combats set turn_done = true where id = state.combat_id;
    perform public.turn_release_step(p_campaign);
  elsif again then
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

-- The server asks for the next step. In a combat it is `claim_combat_step`; otherwise it is as it was, except
-- that the lease says it was not claimed in a combat.
create or replace function public.claim_turn_step(p_campaign uuid, p_lease_seconds int)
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
  if state.combat_id is not null then
    return public.claim_combat_step(p_campaign, p_lease_seconds);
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
      lease_id = lease, step_combat_id = null, step_kind = null, updated_at = now()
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
    lease_id = lease, step_combat_id = null, step_kind = null, updated_at = now()
  where campaign_id = p_campaign;
  return jsonb_build_object(
    'step', 'companion', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
    'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'seat_id', seat.id
  );
end;
$$;

-- The step is done. In a combat: a `foe` or a `companion` has played the turn, which only waits to be passed on
-- (`turn_done`); an `answer` gives the turn back to its owner; a `close` only lets go of its lease, and has
-- nothing to say. With a proposal (the copilot) a `foe` or an `answer` waits in `review` as any step of the game
-- master does. A step that began before the combat, or whose combat has since begun, enters the first turn when it
-- finishes (a proposal of it stays pending); one whose combat ended leaves the table with the players.
create or replace function public.finish_turn_step(p_campaign uuid, p_lease uuid, p_events jsonb, p_proposal uuid)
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
  mode text;
begin
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or p_lease is null or state.lease_id is distinct from p_lease then
    return null;
  end if;
  if jsonb_typeof(events) <> 'array' or jsonb_array_length(events) > 100 then
    raise exception 'the events of a step are a list of at most 100' using errcode = '22023';
  end if;
  if state.step_kind = 'close' and (jsonb_array_length(events) > 0 or p_proposal is not null) then
    raise exception 'a step that only passes the turn says nothing' using errcode = '22023';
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

  mode := public.turn_step_mode(state);
  if mode = 'entering' then
    perform public.turn_release_step(p_campaign);
    perform public.combat_enter_turn(state.combat_id);
  elsif mode = 'gone' then
    perform public.turn_leave_to_players(p_campaign);
  elsif state.phase = 'gm' and p_proposal is not null then
    update public.turn_states set
      gm_step = 'review', proposal_id = p_proposal, attempts = 0, retry_at = null,
      last_error = null, busy_until = null, lease_id = null, step_combat_id = null, step_kind = null,
      updated_at = now()
    where campaign_id = p_campaign;
  elsif mode = 'inside' then
    perform public.combat_lock(state.combat_id);
    if state.step_kind = 'answer' then
      perform public.turn_mark_answered(p_campaign);
      perform public.combat_enter_turn(state.combat_id);
    elsif state.step_kind = 'close' then
      perform public.turn_release_step(p_campaign);
    else
      if state.step_kind = 'foe' then
        perform public.turn_mark_answered(p_campaign);
      end if;
      update public.combats set turn_done = true where id = state.combat_id;
      perform public.turn_release_step(p_campaign);
    end if;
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

-- The game master of the table says they have answered. In a combat only the answer to the person in turn
-- ends this way, and the turn goes back to its owner; the turn of a slot of the game master is passed on, not
-- answered. False if that round is no longer the one waiting for them.
create or replace function public.end_gm_answer(p_campaign uuid, p_round bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
  c public.combats;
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
  if state.combat_id is not null then
    c := public.combat_lock(state.combat_id);
    if public.combat_step_kind(state, c) is distinct from 'answer' then
      return false;
    end if;
    update public.turn_states set
      answered_seq = greatest(
        answered_seq,
        coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
      )
    where campaign_id = p_campaign;
    perform public.combat_enter_turn(c.id);
    return true;
  end if;
  perform public.turn_enter_companions(
    p_campaign,
    coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
  );
  return true;
end;
$$;

-- As it was (20270607000000), and in a combat the round that waits for the proposal goes on as its step would
-- have: an answer gives the turn back to its owner, and a turn of the game master's own is done (its calls
-- are run after, and the server passes the turn).
create or replace function public.approve_gm_proposal(
  p_id uuid,
  p_user uuid,
  p_blocks jsonb,
  p_edited boolean
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_campaign uuid;
  v_names jsonb;
  v_block jsonb;
  v_state public.turn_states;
  v_combat public.combats;
begin
  select campaign_id into v_campaign from public.gm_proposals
    where id = p_id and status = 'pending';
  if not found then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || v_campaign::text, 0));
  select campaign_id, names into v_campaign, v_names from public.gm_proposals
    where id = p_id and status = 'pending' for update;
  if not found or not exists (
    select 1 from public.campaign_members
    where campaign_id = v_campaign and user_id = p_user and role = 'gm'
  ) then
    return false;
  end if;
  if jsonb_array_length(p_blocks) > 0 then
    for v_block in select b from jsonb_array_elements(p_blocks) with ordinality t (b, i) order by i loop
      continue when v_block ->> 'kind' = 'speech' and not coalesce(
        (v_block ->> 'speakerId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false);
      perform public.append_game_event(
        v_campaign, 'person', p_user, null,
        v_block ->> 'kind', 'all', null,
        case v_block ->> 'kind'
          when 'speech' then jsonb_build_object(
            'token_id', v_block ->> 'speakerId',
            'name', pg_catalog.left(
              coalesce(nullif(pg_catalog.btrim(v_names ->> (v_block ->> 'speakerId')), ''), 'alguien'), 80),
            'text', v_block ->> 'text'
          )
          else jsonb_build_object('text', v_block ->> 'text')
        end,
        null
      );
    end loop;
  end if;
  update public.gm_proposals set status = 'approved', decided_at = now() where id = p_id;

  select * into v_state from public.turn_states t where t.campaign_id = v_campaign for update;
  if v_state.campaign_id is not null and v_state.proposal_id = p_id
    and v_state.phase = 'gm' and v_state.gm_step = 'review'
  then
    if v_state.combat_id is null then
      perform public.turn_enter_companions(
        v_campaign,
        coalesce(v_state.answering_upto, 0)
      );
    else
      v_combat := public.combat_lock(v_state.combat_id);
      perform public.turn_mark_answered(v_campaign);
      if public.combat_step_kind(v_state, v_combat) = 'answer' then
        perform public.combat_enter_turn(v_combat.id);
      else
        update public.combats set turn_done = true where id = v_combat.id;
        update public.turn_states set gm_step = 'ai', proposal_id = null, updated_at = now()
        where campaign_id = v_campaign;
      end if;
    end if;
  end if;
  return true;
end;
$$;
