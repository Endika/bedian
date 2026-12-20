-- Short rests and hit dice (F8). A short rest does not move the day: the game master says it is over and the
-- characters that took part may then spend hit dice, one at a time, seeing each roll. `campaign_days.short_rest` holds
-- who may spend, and it is closed by whatever ends the rest: the next rest, the end of the day or a combat that starts.
--
-- `rest_short` opens the window (or closes it, for a rest that is interrupted) and writes the line of the record;
-- `rest_spend` spends one die for one character: it adds to its hit points (never above the maximum the caller says),
-- counts the die in `character_wear` (never more than the caller says it has) and writes the line, under the lock of
-- the turn so that two people spending at once both count. A line of kind `rest` can now be `short` or `spent`, and
-- carry `interrupted`; a person of the line can carry the `die` it spent. `game_event_body_ok` is the version of
-- 20270801000000 with those changes.

create or replace function public.game_event_rested_ok(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'object'
      and p_value - 'name' - 'hp' - 'exhaustion' - 'wakes' - 'die' = '{}'::jsonb
      and public.game_event_text_ok(p_value -> 'name', 1, 80)
      and (not p_value ? 'hp' or public.game_event_int_between(p_value -> 'hp', 0, 100000))
      and (not p_value ? 'exhaustion'
        or (jsonb_typeof(p_value -> 'exhaustion') = 'object'
          and (p_value -> 'exhaustion') - 'from' - 'to' = '{}'::jsonb
          and public.game_event_int_between(p_value -> 'exhaustion' -> 'from', 0, 6)
          and public.game_event_int_between(p_value -> 'exhaustion' -> 'to', 0, 6)))
      and (not p_value ? 'wakes' or p_value -> 'wakes' = 'true'::jsonb)
      and (not p_value ? 'die' or public.game_event_int_between(p_value -> 'die', 2, 100)),
    false
  );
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
        p_body - 'what' - 'day' - 'who' - 'interrupted' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in ('long', 'short', 'spent')
        and (not p_body ? 'interrupted'
          or (p_body -> 'interrupted' = 'true'::jsonb and p_body ->> 'what' in ('long', 'short')))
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


alter table public.campaign_days add column short_rest uuid[] not null default '{}'::uuid[];

-- The day ending closes the window of the short rest, wherever the day was moved from.
create function public.campaign_days_close_short_rest()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.short_rest := '{}'::uuid[];
  return new;
end;
$$;

create trigger campaign_days_close_short_rest
  before update of day on public.campaign_days
  for each row when (old.day is distinct from new.day)
  execute function public.campaign_days_close_short_rest();

-- So does a combat that starts: a rest is stopped by rolling initiative.
create function public.combat_close_short_rest()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.campaign_days set short_rest = '{}'::uuid[]
  where campaign_id = new.campaign_id and short_rest <> '{}'::uuid[];
  return null;
end;
$$;

revoke execute on function public.campaign_days_close_short_rest(), public.combat_close_short_rest()
  from public, anon, authenticated;

create trigger combat_close_short_rest
  after insert on public.combats
  for each row execute function public.combat_close_short_rest();

-- A short rest for the table, once: opens the window of who may spend hit dice, or leaves it closed when the rest
-- was interrupted. Says {applied, reason?}, the day does not move.
--   p_day     the day the caller saw.
--   p_window  the ids of the characters that may spend; each must have a token on a board of the campaign.
--   p_event   the line of the record (kind `rest`), whose key is `p_request_key`.
-- Nothing is written when a combat is on (`combat_running`), when the key is in the record already (`replayed`) or
-- when the day is not `p_day` (`day_moved`).
create function public.rest_short(p_campaign uuid, p_request_key uuid, p_day int, p_window jsonb, p_event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  current_day int;
  window_ uuid[];
begin
  if p_request_key is null or p_day is null or jsonb_typeof(p_window) is distinct from 'array'
    or jsonb_typeof(p_event) <> 'object'
    or p_event - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'body' <> '{}'::jsonb
    or p_event ->> 'kind' is distinct from 'rest'
  then
    raise exception 'a short rest has a key, a day, a window and its line' using errcode = '22023';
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
  select d.day into current_day from public.campaign_days d where d.campaign_id = p_campaign for update;
  if current_day <> p_day then
    return jsonb_build_object('applied', false, 'reason', 'day_moved');
  end if;
  select coalesce(array_agg(distinct e::uuid), '{}'::uuid[]) into window_ from jsonb_array_elements_text(p_window) e;
  if exists (
    select 1 from unnest(window_) c
    where not exists (
      select 1 from public.tokens t join public.boards x on x.id = t.board_id
      where t.character_id = c and x.campaign_id = p_campaign
    )
  ) then
    raise exception 'no such character at this table' using errcode = 'P0002';
  end if;

  perform public.append_game_event(
    p_campaign, p_event ->> 'actor_kind', (p_event ->> 'actor_user_id')::uuid, (p_event ->> 'actor_seat_id')::uuid,
    'rest', p_event ->> 'visibility', null, p_event -> 'body', p_request_key
  );
  update public.campaign_days set short_rest = window_ where campaign_id = p_campaign;
  return jsonb_build_object('applied', true, 'day', p_day);
end;
$$;

-- A hit die spent by a character of the window, once. Says {spent, healed?, reason?}.
--   p_sides   the number of sides of the die.
--   p_limit   how many dice of that size the character has: one more than it has spent is `unfit`.
--   p_heal    what the roll heals, which the hit points never go above `p_max` with.
--   p_event   the line of the record (kind `rest`, what `spent`), whose key is `p_request_key`. It is written with
--             the hit points that were really gained.
-- Nothing is written when the key is in the record already (`replayed`), when the character is not in the window
-- (`closed`) or when it has no die of that size left or no hit points (`unfit`).
create function public.rest_spend(
  p_campaign uuid,
  p_request_key uuid,
  p_character uuid,
  p_sides int,
  p_limit int,
  p_heal int,
  p_max int,
  p_event jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  hit_points int;
  spent_now int;
  gained int;
  body jsonb;
begin
  if p_request_key is null or p_character is null or p_sides is null or p_limit is null or p_heal is null
    or p_max is null or p_sides < 2 or p_limit < 0 or p_heal < 0 or p_max < 1 or jsonb_typeof(p_event) <> 'object'
    or p_event - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'body' <> '{}'::jsonb
    or p_event ->> 'kind' is distinct from 'rest'
  then
    raise exception 'a spent hit die has a key, a character, a die, its limits and its line' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return jsonb_build_object('spent', false, 'reason', 'replayed');
  end if;
  perform 1 from public.campaign_days d
  where d.campaign_id = p_campaign and p_character = any (d.short_rest) for update;
  if not found then
    return jsonb_build_object('spent', false, 'reason', 'closed');
  end if;

  select (ch.data #>> '{hitPoints,current}')::int into hit_points from public.characters ch
  where ch.id = p_character for update;
  if hit_points is null then
    raise exception 'that sheet has no hit points' using errcode = '22023';
  end if;
  insert into public.character_wear (character_id) values (p_character) on conflict do nothing;
  select coalesce((w.spent_hit_dice ->> p_sides::text)::int, 0) into spent_now
  from public.character_wear w where w.character_id = p_character for update;
  if hit_points <= 0 or spent_now >= p_limit then
    return jsonb_build_object('spent', false, 'reason', 'unfit');
  end if;

  update public.character_wear set spent_hit_dice = jsonb_set(spent_hit_dice, array[p_sides::text], to_jsonb(spent_now + 1))
  where character_id = p_character;
  gained := least(p_heal, greatest(p_max - hit_points, 0));
  if gained > 0 then
    update public.characters set data = jsonb_set(data, '{hitPoints,current}', to_jsonb(hit_points + gained))
    where id = p_character;
  end if;
  body := case when gained > 0
    then jsonb_set(p_event -> 'body', '{who,0,hp}', to_jsonb(gained)) else p_event -> 'body' end;
  perform public.append_game_event(
    p_campaign, p_event ->> 'actor_kind', (p_event ->> 'actor_user_id')::uuid, (p_event ->> 'actor_seat_id')::uuid,
    'rest', p_event ->> 'visibility', null, body, p_request_key
  );
  -- Touching the window tells the table that the sheets changed.
  update public.campaign_days set short_rest = short_rest where campaign_id = p_campaign;
  return jsonb_build_object('spent', true, 'healed', gained);
end;
$$;

-- What the characters of the caller have spent, for the export of their data.
create function public.export_character_wear()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object('character_id', w.character_id, 'spent_hit_dice', w.spent_hit_dice)
      order by w.character_id
    ),
    '[]'::jsonb
  )
  from public.character_wear w
  join public.characters ch on ch.id = w.character_id
  where ch.owner_id = (select auth.uid());
$$;

revoke execute on function public.rest_short(uuid, uuid, int, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.rest_short(uuid, uuid, int, jsonb, jsonb) to service_role;
revoke execute on function public.rest_spend(uuid, uuid, uuid, int, int, int, int, jsonb)
  from public, anon, authenticated;
grant execute on function public.rest_spend(uuid, uuid, uuid, int, int, int, int, jsonb) to service_role;
revoke execute on function public.export_character_wear() from public, anon;
grant execute on function public.export_character_wear() to authenticated;
