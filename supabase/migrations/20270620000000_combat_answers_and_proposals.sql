-- Two loose ends of the steps of a combat (20270617000000).
-- 1. What the player in turn says while the AI answers is answered when the turn comes back: `finish_turn_step`
--    of an `answer` reopens the turn if that player spoke or acted in character after the step was claimed.
-- 2. A proposal of the copilot for a turn of a combat belongs to that turn: `approve_gm_proposal` does nothing
--    with one whose turn has passed (and discards it). Which proposals are those is kept in a table of their own,
--    not in `gm_proposals`: the server reads that table whole and refuses a column it does not know, so a new
--    database must keep working with the server of today.
-- `finish_turn_step` and `approve_gm_proposal` start from their latest definition, 20270617000000.

create table public.gm_combat_proposals (
  proposal_id uuid primary key references public.gm_proposals (id) on delete cascade
);
alter table public.gm_combat_proposals enable row level security;
revoke all on public.gm_combat_proposals from public, anon, authenticated;

-- After an answer: whoever owns the turn spoke or acted in character once the step was claimed, and nobody
-- answered it. The turn is theirs again, so the answer is asked for again at once.
create function public.combat_reopen_if_asked(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  pending record;
begin
  if state.campaign_id is null or state.phase <> 'players' then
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
  end if;
end;
$$;

revoke execute on function public.combat_reopen_if_asked(uuid) from public, anon, authenticated, service_role;

-- As it was (20270617000000), except that an answer reopens the turn if its owner spoke again meanwhile, and that
-- the proposal of a step of a combat is kept apart as one that belongs to its turn.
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
    if mode = 'inside' then
      insert into public.gm_combat_proposals (proposal_id) values (p_proposal);
    end if;
  elsif mode = 'inside' then
    perform public.combat_lock(state.combat_id);
    if state.step_kind = 'answer' then
      perform public.turn_mark_answered(p_campaign);
      perform public.combat_enter_turn(state.combat_id);
      perform public.combat_reopen_if_asked(p_campaign);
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


-- As it was (20270617000000), except that the approval of an answer reopens the turn if its owner spoke again while
-- the proposal waited, and that a proposal of a turn of a combat that the round no longer waits for (the
-- turn passed, or the combat ended) is discarded and publishes nothing.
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
  if exists (select 1 from public.gm_combat_proposals c where c.proposal_id = p_id) and not exists (
    select 1 from public.turn_states t
    where t.campaign_id = v_campaign and t.proposal_id = p_id and t.phase = 'gm' and t.gm_step = 'review'
  ) then
    update public.gm_proposals set status = 'discarded', decided_at = now() where id = p_id;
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
        perform public.combat_reopen_if_asked(v_campaign);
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
