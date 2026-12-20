-- Nights without sleep (F8). A table may ask a Constitution save for each night closed without a long rest, and it does not
-- unless its game master says so: `campaign_days.sleep_saves`. `character_wear.sleepless_nights` counts the nights in a row
-- a character has gone without a long rest, which a long rest sets back to 0; the server reads it, rolls the save and writes
-- the count with the rest. It is independent from `campaign_days.needs`.
--
-- `rest_apply` keeps its signature: the wear may also say `sleepless_nights`, and a rest that carries it for a table that
-- does not ask the save was read before the game master turned it off, and is `stale`. `rest_sleep` turns the saves on,
-- with every count at 0, or off, which clears them. The line of a rest can say the roll of that save of each person
-- (`sleep_save`): `game_event_rested_ok` is the version of 20270804000000 with that key. `export_character_wear` gives the count.

alter table public.campaign_days add column sleep_saves boolean not null default false;

alter table public.character_wear
  add column sleepless_nights int not null default 0 check (sleepless_nights between 0 and 100000);

create or replace function public.game_event_rested_ok(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'object'
      and p_value - 'name' - 'hp' - 'exhaustion' - 'wakes' - 'die' - 'food' - 'water' - 'save' - 'sleep_save' - 'dies'
        = '{}'::jsonb
      and public.game_event_text_ok(p_value -> 'name', 1, 80)
      and (not p_value ? 'hp' or public.game_event_int_between(p_value -> 'hp', 0, 100000))
      and (not p_value ? 'exhaustion'
        or (jsonb_typeof(p_value -> 'exhaustion') = 'object'
          and (p_value -> 'exhaustion') - 'from' - 'to' = '{}'::jsonb
          and public.game_event_int_between(p_value -> 'exhaustion' -> 'from', 0, 6)
          and public.game_event_int_between(p_value -> 'exhaustion' -> 'to', 0, 6)))
      and (not p_value ? 'wakes' or p_value -> 'wakes' = 'true'::jsonb)
      and (not p_value ? 'die' or public.game_event_int_between(p_value -> 'die', 2, 100))
      and (not p_value ? 'food'
        or (jsonb_typeof(p_value -> 'food') = 'string' and p_value ->> 'food' in ('all', 'half', 'little', 'none')))
      and (not p_value ? 'water'
        or (jsonb_typeof(p_value -> 'water') = 'string' and p_value ->> 'water' in ('all', 'half', 'little', 'none')))
      and (not p_value ? 'save'
        or (jsonb_typeof(p_value -> 'save') = 'object'
          and (p_value -> 'save') - 'total' - 'dc' = '{}'::jsonb
          and public.game_event_int_between(p_value -> 'save' -> 'total', -10000, 10000)
          and public.game_event_int_between(p_value -> 'save' -> 'dc', 0, 100)))
      and (not p_value ? 'sleep_save'
        or (jsonb_typeof(p_value -> 'sleep_save') = 'object'
          and (p_value -> 'sleep_save') - 'total' - 'dc' = '{}'::jsonb
          and public.game_event_int_between(p_value -> 'sleep_save' -> 'total', -10000, 10000)
          and public.game_event_int_between(p_value -> 'sleep_save' -> 'dc', 0, 1000000)))
      and (not p_value ? 'dies' or p_value -> 'dies' = 'true'::jsonb),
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
  sleep_ boolean;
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
  select d.day, d.needs, d.sleep_saves into current_day, mode_, sleep_
  from public.campaign_days d where d.campaign_id = p_campaign for update;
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
  if not sleep_ and exists (select 1 from jsonb_array_elements(wear) e where e ? 'sleepless_nights') then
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
      - 'thirst_levels' - 'empty_waterskins' - 'sleepless_nights' <> '{}'::jsonb
    then
      raise exception 'the wear of a rest is {character_id, spent_hit_dice, and the counters of food, water and sleep}'
        using errcode = '22023';
    end if;
    insert into public.character_wear (
      character_id, spent_hit_dice, days_without_food, hunger_levels, thirst_levels, empty_waterskins, sleepless_nights
    )
    values (
      (w ->> 'character_id')::uuid, coalesce(w -> 'spent_hit_dice', '{}'::jsonb),
      coalesce((w ->> 'days_without_food')::int, 0), coalesce((w ->> 'hunger_levels')::int, 0),
      coalesce((w ->> 'thirst_levels')::int, 0), coalesce((w ->> 'empty_waterskins')::int, 0),
      coalesce((w ->> 'sleepless_nights')::int, 0)
    )
    on conflict (character_id) do update set
      spent_hit_dice = case when w ? 'spent_hit_dice' then excluded.spent_hit_dice else character_wear.spent_hit_dice end,
      days_without_food = case when w ? 'days_without_food' then excluded.days_without_food
        else character_wear.days_without_food end,
      hunger_levels = case when w ? 'hunger_levels' then excluded.hunger_levels else character_wear.hunger_levels end,
      thirst_levels = case when w ? 'thirst_levels' then excluded.thirst_levels else character_wear.thirst_levels end,
      empty_waterskins = case when w ? 'empty_waterskins' then excluded.empty_waterskins
        else character_wear.empty_waterskins end,
      sleepless_nights = case when w ? 'sleepless_nights' then excluded.sleepless_nights
        else character_wear.sleepless_nights end;
  end loop;

  perform public.append_game_event(
    p_campaign, p_event ->> 'actor_kind', (p_event ->> 'actor_user_id')::uuid, (p_event ->> 'actor_seat_id')::uuid,
    'rest', p_event ->> 'visibility', null, p_event -> 'body', p_request_key
  );
  update public.campaign_days set day = p_day + days_ where campaign_id = p_campaign;
  return jsonb_build_object('applied', true, 'day', p_day + days_);
end;
$$;

-- Asks the save for the nights without a long rest, or stops. Says {on}. Turning it on starts every count of the characters
-- at the table at 0, and turning it off clears them; asking for what it is changes nothing.
create function public.rest_sleep(p_campaign uuid, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  current_on boolean;
begin
  if p_on is null then
    raise exception 'the save of a night without sleep is asked or it is not' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  insert into public.campaign_days (campaign_id) values (p_campaign) on conflict do nothing;
  select d.sleep_saves into current_on from public.campaign_days d where d.campaign_id = p_campaign for update;
  if current_on = p_on then
    return jsonb_build_object('on', p_on);
  end if;
  update public.character_wear set sleepless_nights = 0
  where character_id in (
    select t.character_id from public.tokens t join public.boards x on x.id = t.board_id
    where x.campaign_id = p_campaign and t.character_id is not null
  );
  update public.campaign_days set sleep_saves = p_on where campaign_id = p_campaign;
  return jsonb_build_object('on', p_on);
end;
$$;

-- What the characters of the caller have spent and carry of food and water, and how many nights they have gone without a
-- long rest, for the export of their data.
create or replace function public.export_character_wear()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'character_id', w.character_id, 'spent_hit_dice', w.spent_hit_dice, 'days_without_food', w.days_without_food,
        'hunger_levels', w.hunger_levels, 'thirst_levels', w.thirst_levels, 'empty_waterskins', w.empty_waterskins,
        'sleepless_nights', w.sleepless_nights
      )
      order by w.character_id
    ),
    '[]'::jsonb
  )
  from public.character_wear w
  join public.characters ch on ch.id = w.character_id
  where ch.owner_id = (select auth.uid());
$$;

revoke execute on function public.rest_sleep(uuid, boolean) from public, anon, authenticated;
grant execute on function public.rest_sleep(uuid, boolean) to service_role;
