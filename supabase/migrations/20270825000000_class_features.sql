-- The features a class counts between rests (Second Wind and Action Surge of the fighter). What a character has spent of
-- them is in `character_wear`, which nobody reads or writes but the server, so a player cannot give themselves uses.
--
-- A sheet change can carry `use` {feature, max}, which counts one use and is refused past `max`. What is spent of a turn
-- can carry `surged`, which gives the action back with its attacks and is remembered until the next turn of the
-- creature. A long rest gives every use back; a short one all but the Second Wind, of which it gives one. The functions
-- are the versions there were with those changes.

alter table public.character_wear add column spent_features jsonb not null default '{}'::jsonb
  check (jsonb_typeof(spent_features) = 'object');
alter table public.combatants add column surged boolean not null default false;

create function public.character_use_feature(p_character uuid, p_use jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  feature_ text := p_use ->> 'feature';
  used int;
begin
  if feature_ is null or feature_ not in ('second-wind', 'action-surge')
    or not public.game_event_int_between(p_use -> 'max', 1, 20)
  then
    raise exception 'a use is {feature, max}' using errcode = '22023';
  end if;
  insert into public.character_wear (character_id) values (p_character) on conflict do nothing;
  select coalesce((w.spent_features ->> feature_)::int, 0) + 1 into used
  from public.character_wear w where w.character_id = p_character for update;
  if used > (p_use ->> 'max')::int then
    raise exception 'no uses left of that feature' using errcode = '22023';
  end if;
  update public.character_wear set spent_features = jsonb_set(spent_features, array[feature_], to_jsonb(used))
  where character_id = p_character;
end;
$$;

revoke execute on function public.character_use_feature(uuid, jsonb) from public, anon, authenticated;

create or replace function public.combat_write_sheets(p_board uuid, p_sheets jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
begin
  for e in select x from jsonb_array_elements(p_sheets) x loop
    if jsonb_typeof(e) <> 'object' or e - 'character_id' - 'current' - 'temporary' - 'use' <> '{}'::jsonb then
      raise exception 'a sheet change is {character_id, current, temporary, use}' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.tokens t where t.character_id = (e ->> 'character_id')::uuid and t.board_id = p_board
    ) then
      raise exception 'no such character on this board' using errcode = 'P0002';
    end if;
    update public.characters ch set data = jsonb_set(
      jsonb_set(
        ch.data, '{hitPoints,current}',
        case when e ? 'current' then to_jsonb(greatest((e ->> 'current')::int, 0)) else ch.data #> '{hitPoints,current}' end
      ),
      '{hitPoints,temporary}',
      case when e ? 'temporary' then to_jsonb(greatest((e ->> 'temporary')::int, 0))
        else coalesce(ch.data #> '{hitPoints,temporary}', '0'::jsonb) end
    )
    where ch.id = (e ->> 'character_id')::uuid and ch.data #> '{hitPoints,current}' is not null;
    if e ? 'use' then
      perform public.character_use_feature((e ->> 'character_id')::uuid, e -> 'use');
    end if;
  end loop;
end;
$$;

create or replace function public.combat_apply(
  p_combat uuid,
  p_round int,
  p_position int,
  p_request_key uuid,
  p_board uuid,
  p_board_version int,
  p_tokens jsonb,
  p_sheets jsonb,
  p_spent jsonb,
  p_events jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
  tokens_ jsonb := coalesce(p_tokens, '[]'::jsonb);
  sheets jsonb := coalesce(p_sheets, '[]'::jsonb);
  spent jsonb := coalesce(p_spent, '[]'::jsonb);
  e jsonb;
  board_version int;
begin
  if p_request_key is null or jsonb_typeof(coalesce(p_events, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_events, '[]'::jsonb)) = 0
    or jsonb_typeof(tokens_) <> 'array' or jsonb_typeof(sheets) <> 'array' or jsonb_typeof(spent) <> 'array'
  then
    raise exception 'an action has a key, lists and at least one line' using errcode = '22023';
  end if;
  if c.id is null then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = c.campaign_id and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  if c.round <> p_round or c.turn_position <> p_position then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if p_board is distinct from c.board_id then
    raise exception 'that is not the board of this combat' using errcode = '22023';
  end if;
  select b.version into board_version from public.boards b where b.id = c.board_id for update;
  if board_version <> p_board_version then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;

  perform public.combat_write_tokens(c.board_id, tokens_);
  perform public.combat_write_sheets(c.board_id, sheets);

  for e in select x from jsonb_array_elements(spent) x loop
    if jsonb_typeof(e) <> 'object' or e - 'token_id' - 'moved_feet' - 'dashes' - 'attacks_made' - 'action_used'
      - 'bonus_used' - 'disengaged' - 'dodging' - 'reaction_used' - 'surged' <> '{}'::jsonb
    then
      raise exception 'what is spent is {token_id, moved_feet, dashes, ...}' using errcode = '22023';
    end if;
    update public.combatants k set
      moved_feet = k.moved_feet + coalesce((e ->> 'moved_feet')::int, 0),
      dashes = k.dashes + coalesce((e ->> 'dashes')::smallint, 0),
      attacks_made = case when e ? 'surged' then 0
        else k.attacks_made + coalesce((e ->> 'attacks_made')::smallint, 0) end,
      action_used = not e ? 'surged' and (k.action_used or coalesce((e ->> 'action_used')::boolean, false)),
      surged = k.surged or e ? 'surged',
      bonus_used = k.bonus_used or coalesce((e ->> 'bonus_used')::boolean, false),
      disengaged = k.disengaged or coalesce((e ->> 'disengaged')::boolean, false),
      dodging = k.dodging or coalesce((e ->> 'dodging')::boolean, false),
      reaction_used = k.reaction_used or coalesce((e ->> 'reaction_used')::boolean, false)
    where k.combat_id = c.id and k.token_id = (e ->> 'token_id')::uuid;
    if not found then
      raise exception 'no such combatant' using errcode = 'P0002';
    end if;
  end loop;

  if jsonb_array_length(tokens_) > 0 or jsonb_array_length(spent) > 0 then
    -- Each row touched the version of the board once; the board has changed once. What is spent moves it as
    -- well: two requests that change no token must not both find the same turn to spend.
    update public.boards set version = p_board_version + 1 where id = c.board_id and version <> p_board_version + 1;
    board_version := p_board_version + 1;
  end if;
  perform public.combat_append_events(c.campaign_id, p_events, p_request_key);
  update public.combats set version = version + 1 where id = c.id;
  return jsonb_build_object('applied', true, 'board_version', board_version);
end;
$$;

create or replace function public.combat_advance(
  p_combat uuid,
  p_round int,
  p_position int,
  p_next_round int,
  p_next_position int,
  p_events jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
begin
  if c.id is null or c.round <> p_round or c.turn_position <> p_position then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if not (
    (p_next_round = c.round and p_next_position > c.turn_position) or p_next_round = c.round + 1
  ) or not exists (
    select 1 from public.combatants k where k.combat_id = c.id and k.position = p_next_position
  ) then
    raise exception 'that is not the turn that follows' using errcode = '22023';
  end if;
  update public.combatants set
    moved_feet = 0, dashes = 0, action_used = false, bonus_used = false, attacks_made = 0,
    disengaged = false, dodging = false, reaction_used = false, surged = false
  where combat_id = c.id and position = p_next_position;
  update public.combats set
    round = p_next_round, turn_position = p_next_position, turn_done = false, version = version + 1
  where id = c.id;
  perform public.combat_append_events(c.campaign_id, p_events, null);
  perform public.combat_enter_turn(c.id);
  return jsonb_build_object('applied', true, 'round', p_next_round, 'position', p_next_position);
end;
$$;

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
          or (jsonb_typeof(p_body -> 'action_id') = 'string'
            and p_body ->> 'action_id' in ('dash', 'disengage', 'dodge', 'second-wind', 'action-surge')))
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
        and p_body ->> 'of' in ('coins', 'item', 'xp', 'spell')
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
$$;

create or replace function public.rest_long(
  p_campaign uuid, p_request_key uuid, p_day int, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb,
  p_rested uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  done jsonb := public.rest_apply(p_campaign, p_request_key, p_day, p_boards, p_sheets, p_wear, p_event);
begin
  if (done ->> 'applied')::boolean then
    update public.character_wear w set spent_features = '{}'::jsonb
    where w.character_id = any (p_rested) and w.spent_features <> '{}'::jsonb
      and w.character_id in (select (s ->> 'character_id')::uuid from jsonb_array_elements(p_sheets) s);
    update public.characters ch set data = ch.data - 'spentSlots'
    where ch.id = any (p_rested) and ch.data ? 'spentSlots'
      and ch.id in (select (s ->> 'character_id')::uuid from jsonb_array_elements(p_sheets) s);
  end if;
  return done;
end;
$$;

create or replace function public.rest_break(
  p_campaign uuid, p_request_key uuid, p_day int, p_window jsonb, p_event jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  done jsonb := public.rest_short(p_campaign, p_request_key, p_day, p_window, p_event);
begin
  if (done ->> 'applied')::boolean then
    update public.character_wear w set spent_features = case
      when (w.spent_features ->> 'second-wind')::int > 1
        then jsonb_build_object('second-wind', (w.spent_features ->> 'second-wind')::int - 1)
      else '{}'::jsonb end
    where w.spent_features <> '{}'::jsonb
      and w.character_id in (select e::uuid from jsonb_array_elements_text(p_window) e);
    update public.characters ch set data = case
      when (ch.data -> 'spentSlots') - 'pact' = '{}'::jsonb then ch.data - 'spentSlots'
      else ch.data #- '{spentSlots,pact}' end
    where ch.data -> 'spentSlots' ? 'pact'
      and ch.id in (select e::uuid from jsonb_array_elements_text(p_window) e);
  end if;
  return done;
end;
$$;
