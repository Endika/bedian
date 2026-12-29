-- What the AI game master is doing while the table waits, and a line for everyone when it gives up without an answer.

create function public.gm_doing_ok(p_doing text) returns boolean
language sql immutable set search_path = '' as $$
  select p_doing in ('reading', 'looking', 'moving', 'travelling', 'fighting', 'resolving', 'telling')
$$;

alter table public.turn_states
  add column doing text check (public.gm_doing_ok(doing)),
  add column step smallint check (step > 0),
  add column max_steps smallint check (max_steps >= step);
grant select (doing, step, max_steps) on public.turn_states to authenticated;

-- Another lease is another try: what the last one did is not what this one does.
create function public.turn_forget_progress() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.doing := null;
  new.step := null;
  new.max_steps := null;
  return new;
end;
$$;
create trigger turn_forget_progress before update of lease_id on public.turn_states
  for each row when (new.lease_id is not null and new.lease_id is distinct from old.lease_id)
  execute function public.turn_forget_progress();

create function public.turn_progress(p_campaign uuid, p_lease uuid, p_doing text, p_step integer, p_max_steps integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.turn_states set doing = p_doing, step = p_step, max_steps = p_max_steps, updated_at = now()
  where campaign_id = p_campaign and lease_id = p_lease;
  return found;
end;
$$;

create or replace function public.game_event_body_ok(p_kind text, p_body jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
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
          - 'outcome' - 'range' - 'damage' - 'damage_type_id' - 'surprised' - 'group' - 'twin' = '{}'::jsonb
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
        and (not p_body ? 'damage_type_id' or public.game_event_slug_ok(p_body -> 'damage_type_id'))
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
          or public.game_event_slug_ok(p_body -> 'action_id'))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'combat_area' then
        p_body - 'who' - 'damage_type_id' - 'shape' - 'cells' - 'twin' = '{}'::jsonb
        and p_body ? 'who' and public.game_event_sig_ok(p_body -> 'who')
        and (not p_body ? 'damage_type_id' or public.game_event_slug_ok(p_body -> 'damage_type_id'))
        and jsonb_typeof(p_body -> 'shape') = 'string'
        and p_body ->> 'shape' in ('sphere', 'cone', 'line', 'cube')
        and public.game_event_cells_ok(p_body -> 'cells')
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'session' then
        p_body - 'step' - 'number' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'step') = 'string'
        and p_body ->> 'step' in ('start', 'end')
        and public.game_event_int_between(p_body -> 'number', 1, 100000)
      when 'gm_lost' then
        p_body - 'reason' - 'doing' = '{}'::jsonb
        and coalesce(p_body ->> 'reason', '') in ('unavailable', 'timeout', 'invalid_reply', 'out_of_budget')
        and (not p_body ? 'doing' or public.gm_doing_ok(p_body ->> 'doing') is true)
      when 'gm_mode' then
        p_body - 'mode' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'mode') = 'string'
        and p_body ->> 'mode' in ('ia', 'copiloto', 'humano')
      when 'rest' then
        p_body - 'what' - 'day' - 'days' - 'who' - 'interrupted' - 'needs' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in ('long', 'short', 'sleepless', 'spent')
        and (not p_body ? 'interrupted'
          or (p_body -> 'interrupted' = 'true'::jsonb and p_body ->> 'what' in ('long', 'short')))
        and (not p_body ? 'days'
          or (p_body ->> 'what' in ('long', 'sleepless') and not p_body ? 'interrupted'
            and public.game_event_int_between(p_body -> 'days', 2, 30)))
        and (not p_body ? 'needs'
          or (p_body ->> 'what' in ('long', 'sleepless') and public.game_event_needs_ok(p_body -> 'needs')))
        and public.game_event_int_between(p_body -> 'day', 1, 100000)
        and case when jsonb_typeof(p_body -> 'who') = 'array'
          then jsonb_array_length(p_body -> 'who') <= 100
            and not exists (
              select 1 from jsonb_array_elements(p_body -> 'who') w where not public.game_event_rested_ok(w)
            )
            and case when p_body ->> 'what' = 'spent'
              then jsonb_array_length(p_body -> 'who') = 1 and (p_body -> 'who' -> 0) ? 'die'
              else not exists (select 1 from jsonb_array_elements(p_body -> 'who') w where w ? 'die')
              end
          else false
          end
      when 'award' then
        p_body - 'who' - 'of' - 'what' - 'amount' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'of') = 'string'
        and p_body ->> 'of' in ('coins', 'item', 'xp', 'spell', 'free-spell', 'slots', 'sorcery')
        and public.game_event_text_ok(p_body -> 'what', case when p_body ->> 'of' = 'xp' then 0 else 1 end, 200)
        and public.game_event_int_between(p_body -> 'amount', -1000000, 1000000)
        and p_body -> 'amount' <> '0'::jsonb
        and case when jsonb_typeof(p_body -> 'who') = 'array'
          then jsonb_array_length(p_body -> 'who') between 1 and 20
            and not exists (
              select 1 from jsonb_array_elements(p_body -> 'who') w where not public.game_event_text_ok(w, 1, 80)
            )
          else false
          end
      when 'map_wanted' then
        p_body - 'place_id' - 'companion_ids' = '{}'::jsonb
        and public.game_event_uuid_ok(p_body -> 'place_id')
        and (not p_body ? 'companion_ids'
          or case when jsonb_typeof(p_body -> 'companion_ids') = 'array'
            then jsonb_array_length(p_body -> 'companion_ids') between 1 and 50
              and not exists (
                select 1 from jsonb_array_elements(p_body -> 'companion_ids') as companion (id)
                where not public.game_event_uuid_ok(companion.id)
              )
            else false
          end)
      else false
    end,
    false
  );
$_$;

alter table public.game_events drop constraint game_events_kind_check,
  add constraint game_events_kind_check check (kind in ('message', 'narration', 'roll', 'roll_revealed', 'speech', 'combat', 'combat_roll', 'combat_effect', 'session', 'gm_mode', 'combat_area', 'rest', 'award', 'map_wanted', 'gm_lost'));

-- What is not up to the AI (no board, no model) is told by the banner alone.
create function public.turn_tell_lost(p_campaign uuid, p_error text, p_doing text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_error in ('unavailable', 'timeout', 'invalid_reply', 'out_of_budget') then
    perform public.append_game_event(p_campaign, 'ai_gm', null, null, 'gm_lost', 'all', null,
      jsonb_strip_nulls(jsonb_build_object('reason', p_error, 'doing', p_doing)), null);
  end if;
end;
$$;

create or replace function public.turn_record_failure(p_campaign uuid, p_error text, p_retryable boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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
    perform public.turn_tell_lost(p_campaign, p_error, state.doing);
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
    perform public.turn_tell_lost(p_campaign, p_error, state.doing);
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

revoke all on function public.gm_doing_ok(text) from public;
revoke all on function public.turn_forget_progress() from public, anon, authenticated, service_role;
revoke all on function public.turn_progress(uuid, uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.turn_tell_lost(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.gm_doing_ok(text) to anon, authenticated, service_role;
grant execute on function public.turn_progress(uuid, uuid, text, integer, integer) to service_role;
