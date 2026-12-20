-- Journeys of several days (F8). A night without sleep closes the day with no rest, and a journey closes up to thirty
-- days in one write under one line of the record: `rest_apply` keeps its signature, and the line says how many days it
-- closed (`days`, from 2 to 30; one is not said), so the clock and the record cannot disagree: the day moves by what the
-- line says. The line of a rest may now be `sleepless`, and `needs` may be on it. `game_event_body_ok` is the version of
-- 20270804000000 with those keys, and `rest_apply` the same with the day moved by them.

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
            and p_body ->> 'action_id' in ('dash', 'disengage', 'dodge')))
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
      else false
    end,
    false
  );
$$;

create or replace function public.rest_apply(
  p_campaign uuid,
  p_request_key uuid,
  p_day int,
  p_boards jsonb,
  p_sheets jsonb,
  p_wear jsonb,
  p_event jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  boards_ jsonb := coalesce(p_boards, '[]'::jsonb);
  sheets jsonb := coalesce(p_sheets, '[]'::jsonb);
  wear jsonb := coalesce(p_wear, '[]'::jsonb);
  current_day int;
  days_ int := 1;
  mode_ text;
  stack jsonb;
  kept jsonb;
  item text;
  amount int;
  left_ int;
  have int;
  b jsonb;
  s jsonb;
  w jsonb;
  found_version int;
  found_stamp timestamptz;
  moved_tokens boolean;
begin
  if p_request_key is null or p_day is null or jsonb_typeof(boards_) <> 'array' or jsonb_typeof(sheets) <> 'array'
    or jsonb_typeof(wear) <> 'array' or jsonb_typeof(p_event) <> 'object'
    or p_event - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'body' <> '{}'::jsonb
    or p_event ->> 'kind' is distinct from 'rest'
  then
    raise exception 'a rest has a key, a day, lists and its line' using errcode = '22023';
  end if;
  if p_event -> 'body' ? 'days' then
    if not public.game_event_int_between(p_event -> 'body' -> 'days', 2, 30) then
      raise exception 'a journey closes from 2 to 30 days' using errcode = '22023';
    end if;
    days_ := (p_event -> 'body' ->> 'days')::int;
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    return jsonb_build_object('applied', false, 'reason', 'combat_running');
  end if;
  insert into public.campaign_days (campaign_id) values (p_campaign) on conflict do nothing;
  select d.day, d.needs into current_day, mode_ from public.campaign_days d where d.campaign_id = p_campaign for update;
  if current_day <> p_day then
    return jsonb_build_object('applied', false, 'reason', 'day_moved');
  end if;
  if mode_ = 'off' and (
    exists (select 1 from jsonb_array_elements(sheets) e where e ? 'take')
    or exists (
      select 1 from jsonb_array_elements(wear) e
      where e ?| array['days_without_food', 'hunger_levels', 'thirst_levels', 'empty_waterskins']
    )
  ) then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;

  -- Boards first, then sheets, each in the order of their ids.
  if (select coalesce(array_agg(x.id order by x.id), '{}') from public.boards x where x.campaign_id = p_campaign)
    is distinct from (
      select coalesce(array_agg((e ->> 'id')::uuid order by (e ->> 'id')::uuid), '{}')
      from jsonb_array_elements(boards_) e
    )
  then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;
  for b in
    select e from jsonb_array_elements(boards_) e order by (e ->> 'id')::uuid
  loop
    if jsonb_typeof(b) <> 'object' or b - 'id' - 'version' - 'tokens' <> '{}'::jsonb
      or jsonb_typeof(b -> 'tokens') <> 'array'
    then
      raise exception 'a board of a rest is {id, version, tokens}' using errcode = '22023';
    end if;
    select x.version into found_version from public.boards x where x.id = (b ->> 'id')::uuid for update;
    if found_version <> (b ->> 'version')::int then
      return jsonb_build_object('applied', false, 'reason', 'stale');
    end if;
  end loop;
  for s in
    select e from jsonb_array_elements(sheets) e order by (e ->> 'character_id')::uuid
  loop
    if jsonb_typeof(s) <> 'object'
      or s - 'character_id' - 'updated_at' - 'current' - 'temporary' - 'take' <> '{}'::jsonb
      or (s ? 'take' and (
        jsonb_typeof(s -> 'take') <> 'object'
        or exists (
          select 1 from jsonb_each(s -> 'take') t
          where jsonb_typeof(t.value) <> 'number' or t.value::text !~ '^[1-9][0-9]{0,5}$'
        )))
    then
      raise exception 'a sheet of a rest is {character_id, updated_at, current, temporary, take}' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.tokens t join public.boards x on x.id = t.board_id
      where t.character_id = (s ->> 'character_id')::uuid and x.campaign_id = p_campaign
    ) then
      raise exception 'no such character at this table' using errcode = 'P0002';
    end if;
    select ch.updated_at into found_stamp from public.characters ch
    where ch.id = (s ->> 'character_id')::uuid for update;
    if found_stamp is null or found_stamp <> (s ->> 'updated_at')::timestamptz then
      return jsonb_build_object('applied', false, 'reason', 'stale');
    end if;
  end loop;

  for b in select e from jsonb_array_elements(boards_) e loop
    moved_tokens := jsonb_array_length(b -> 'tokens') > 0;
    perform public.combat_write_tokens((b ->> 'id')::uuid, b -> 'tokens');
    if moved_tokens then
      update public.boards set version = (b ->> 'version')::int + 1
      where id = (b ->> 'id')::uuid and version <> (b ->> 'version')::int + 1;
    end if;
  end loop;
  for s in select e from jsonb_array_elements(sheets) e loop
    if s ? 'current' or s ? 'temporary' then
      update public.characters ch set data = jsonb_set(
        jsonb_set(
          ch.data, '{hitPoints,current}',
          case when s ? 'current' then to_jsonb(greatest((s ->> 'current')::int, 0))
            else ch.data #> '{hitPoints,current}' end
        ),
        '{hitPoints,temporary}',
        case when s ? 'temporary' then to_jsonb(greatest((s ->> 'temporary')::int, 0))
          else coalesce(ch.data #> '{hitPoints,temporary}', '0'::jsonb) end
      )
      where ch.id = (s ->> 'character_id')::uuid and ch.data #> '{hitPoints,current}' is not null;
      if not found then
        raise exception 'that sheet has no hit points' using errcode = '22023';
      end if;
    end if;
    if s ? 'take' then
      for item, amount in select t.key, (t.value #>> '{}')::int from jsonb_each(s -> 'take') t loop
        select ch.data -> 'equipment' into stack from public.characters ch where ch.id = (s ->> 'character_id')::uuid;
        select coalesce(sum((e.value ->> 'quantity')::int), 0) into have
        from jsonb_array_elements(coalesce(stack, '[]'::jsonb)) e where e.value ->> 'itemId' = item;
        if have < amount then
          raise exception 'that sheet does not carry what the rest takes' using errcode = '22023';
        end if;
        kept := '[]'::jsonb;
        left_ := amount;
        for w in select e.value from jsonb_array_elements(stack) with ordinality e (value, n) order by e.n loop
          if w ->> 'itemId' = item and left_ > 0 then
            have := least(left_, (w ->> 'quantity')::int);
            left_ := left_ - have;
            if (w ->> 'quantity')::int > have then
              kept := kept || jsonb_build_array(jsonb_set(w, '{quantity}', to_jsonb((w ->> 'quantity')::int - have)));
            end if;
          else
            kept := kept || jsonb_build_array(w);
          end if;
        end loop;
        update public.characters ch set data = jsonb_set(ch.data, '{equipment}', kept)
        where ch.id = (s ->> 'character_id')::uuid;
      end loop;
    end if;
  end loop;
  for w in select e from jsonb_array_elements(wear) e loop
    if jsonb_typeof(w) <> 'object' or w - 'character_id' - 'spent_hit_dice' - 'days_without_food' - 'hunger_levels'
      - 'thirst_levels' - 'empty_waterskins' <> '{}'::jsonb
    then
      raise exception 'the wear of a rest is {character_id, spent_hit_dice, and the counters of food and water}'
        using errcode = '22023';
    end if;
    insert into public.character_wear (
      character_id, spent_hit_dice, days_without_food, hunger_levels, thirst_levels, empty_waterskins
    )
    values (
      (w ->> 'character_id')::uuid, coalesce(w -> 'spent_hit_dice', '{}'::jsonb),
      coalesce((w ->> 'days_without_food')::int, 0), coalesce((w ->> 'hunger_levels')::int, 0),
      coalesce((w ->> 'thirst_levels')::int, 0), coalesce((w ->> 'empty_waterskins')::int, 0)
    )
    on conflict (character_id) do update set
      spent_hit_dice = case when w ? 'spent_hit_dice' then excluded.spent_hit_dice else character_wear.spent_hit_dice end,
      days_without_food = case when w ? 'days_without_food' then excluded.days_without_food
        else character_wear.days_without_food end,
      hunger_levels = case when w ? 'hunger_levels' then excluded.hunger_levels else character_wear.hunger_levels end,
      thirst_levels = case when w ? 'thirst_levels' then excluded.thirst_levels else character_wear.thirst_levels end,
      empty_waterskins = case when w ? 'empty_waterskins' then excluded.empty_waterskins
        else character_wear.empty_waterskins end;
  end loop;

  perform public.append_game_event(
    p_campaign, p_event ->> 'actor_kind', (p_event ->> 'actor_user_id')::uuid, (p_event ->> 'actor_seat_id')::uuid,
    'rest', p_event ->> 'visibility', null, p_event -> 'body', p_request_key
  );
  update public.campaign_days set day = p_day + days_ where campaign_id = p_campaign;
  return jsonb_build_object('applied', true, 'day', p_day + days_);
end;
$$;
