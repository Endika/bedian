-- The day of the game and the long rest (F8). A table has one clock: the number of the day, which the game master
-- moves and nobody else, and a long rest closes it. Resting and closing the day are a single write, `rest_apply`,
-- all or nothing: it changes the hit points of the sheets, what the creatures have spent and the exhaustion of the
-- tokens, the day and the line of the record together, and writes none of it if a combat is on, if the day is not the
-- one the caller saw, or if a board or a sheet changed since the caller read it.
--
-- `campaign_days` holds the day of a campaign (a campaign with no row is at day 1) and `character_wear` what a
-- character has spent that its sheet does not hold: the sheet's reader rejects keys it does not know, and its owner may
-- write the whole of `data`. Neither table is the browser's: the function `rest` reads them for each person.
-- A new kind of line, `rest`, says who recovered what and a new notice, `days`, that the day changed. A reader that
-- does not know the kind skips it. `game_event_body_ok` is the version of 20270722000000 with the new case.

create function public.game_event_rested_ok(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'object'
      and p_value - 'name' - 'hp' - 'exhaustion' - 'wakes' = '{}'::jsonb
      and public.game_event_text_ok(p_value -> 'name', 1, 80)
      and (not p_value ? 'hp' or public.game_event_int_between(p_value -> 'hp', 0, 100000))
      and (not p_value ? 'exhaustion'
        or (jsonb_typeof(p_value -> 'exhaustion') = 'object'
          and (p_value -> 'exhaustion') - 'from' - 'to' = '{}'::jsonb
          and public.game_event_int_between(p_value -> 'exhaustion' -> 'from', 0, 6)
          and public.game_event_int_between(p_value -> 'exhaustion' -> 'to', 0, 6)))
      and (not p_value ? 'wakes' or p_value -> 'wakes' = 'true'::jsonb),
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
        p_body - 'what' - 'day' - 'who' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' = 'long'
        and public.game_event_int_between(p_body -> 'day', 1, 100000)
        and case when jsonb_typeof(p_body -> 'who') = 'array'
          then jsonb_array_length(p_body -> 'who') <= 100
            and not exists (
              select 1 from jsonb_array_elements(p_body -> 'who') w where not public.game_event_rested_ok(w)
            )
          else false
          end
      else false
    end,
    false
  );
$$;

alter table public.game_events drop constraint game_events_kind_check;
alter table public.game_events add constraint game_events_kind_check
  check (kind in (
    'message', 'narration', 'roll', 'roll_revealed', 'speech', 'combat', 'combat_roll', 'combat_effect', 'session',
    'gm_mode', 'combat_area', 'rest'
  ));

alter table public.table_notices drop constraint table_notices_kind_check;
alter table public.table_notices add constraint table_notices_kind_check
  check (kind in ('board', 'boards', 'rolls', 'seats', 'narrations', 'events', 'turn', 'combat', 'sessions', 'days'));

create table public.campaign_days (
  campaign_id uuid primary key references public.campaigns (id) on delete cascade,
  day int not null default 1 check (day between 1 and 100000)
);

create table public.character_wear (
  character_id uuid primary key references public.characters (id) on delete cascade,
  -- The hit dice spent since the last long rest, by the number of sides of the die: {"8": 2}.
  spent_hit_dice jsonb not null default '{}'::jsonb check (jsonb_typeof(spent_hit_dice) = 'object')
);

alter table public.campaign_days enable row level security;
alter table public.character_wear enable row level security;
revoke all on public.campaign_days, public.character_wear from public, anon, authenticated;

create function public.table_notice_days()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.table_notice(new.campaign_id, 'days', new.campaign_id, 1);
  return null;
end;
$$;

revoke execute on function public.table_notice_days() from public, anon, authenticated;

create trigger table_notice_days
  after insert or update on public.campaign_days
  for each row execute function public.table_notice_days();

-- A long rest for the creatures of a table, once. Says {applied, reason?, day?}.
--   p_day        the day the caller saw; the day moves to the next one.
--   p_boards     every board of the campaign as the caller read it: [{id, version, tokens}], `tokens` as
--                `combat_write_tokens` takes them. A board that is not in the list, or is at another version, is stale.
--   p_sheets     the sheets the plan was made from: [{character_id, updated_at, current?, temporary?}]. `updated_at` is
--                the text the caller read; a sheet that moved since, or is gone, is stale. Only the numbers given are
--                written, and only to a character that has a token on a board of the campaign.
--   p_wear       what the characters have spent now: [{character_id, spent_hit_dice}].
--   p_event      the line of the record (kind `rest`), whose key is `p_request_key`.
-- Nothing is written when a combat is on (`combat_running`), when the key is in the record already (`replayed`),
-- when the day is not `p_day` (`day_moved`) or when something changed since it was read (`stale`).
create function public.rest_apply(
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
    if jsonb_typeof(s) <> 'object' or s - 'character_id' - 'updated_at' - 'current' - 'temporary' <> '{}'::jsonb then
      raise exception 'a sheet of a rest is {character_id, updated_at, current, temporary}' using errcode = '22023';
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
  end loop;
  for w in select e from jsonb_array_elements(wear) e loop
    if jsonb_typeof(w) <> 'object' or w - 'character_id' - 'spent_hit_dice' <> '{}'::jsonb then
      raise exception 'the wear of a rest is {character_id, spent_hit_dice}' using errcode = '22023';
    end if;
    insert into public.character_wear (character_id, spent_hit_dice)
    values ((w ->> 'character_id')::uuid, w -> 'spent_hit_dice')
    on conflict (character_id) do update set spent_hit_dice = excluded.spent_hit_dice;
  end loop;

  perform public.append_game_event(
    p_campaign, p_event ->> 'actor_kind', (p_event ->> 'actor_user_id')::uuid, (p_event ->> 'actor_seat_id')::uuid,
    'rest', p_event ->> 'visibility', null, p_event -> 'body', p_request_key
  );
  update public.campaign_days set day = p_day + 1 where campaign_id = p_campaign;
  return jsonb_build_object('applied', true, 'day', p_day + 1);
end;
$$;

revoke execute on function public.rest_apply(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.rest_apply(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb) to service_role;
