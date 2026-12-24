-- What the story gives a character or takes from it (coins, things, experience) goes on its sheet, with a line in the
-- record that tells it. A new kind of line, safe for a reader that skips the kinds it does not know.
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
      else false
    end,
    false
  );
$$;

alter table public.game_events drop constraint game_events_kind_check;
alter table public.game_events add constraint game_events_kind_check
  check (kind in (
    'message', 'narration', 'roll', 'roll_revealed', 'speech', 'combat', 'combat_roll', 'combat_effect', 'session',
    'gm_mode', 'combat_area', 'rest', 'award'
  ));

-- Writes what a character carries and the line, both or neither. The sheet is
-- {character_id, updated_at, coins, equipment, keepsakes, spent_slots}: it is written only over the version it was read
-- at, and nothing else of it is touched. The key names the award: the same one twice is written once. Answers `written`, or `stale` when
-- the sheet changed meanwhile.
create function public.character_award(p_campaign uuid, p_request_key uuid, p_sheet jsonb, p_body jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  character_ uuid := (p_sheet ->> 'character_id')::uuid;
  found_stamp timestamptz;
begin
  if p_campaign is null or p_request_key is null
    or p_sheet - 'character_id' - 'updated_at' - 'coins' - 'equipment' - 'keepsakes' - 'spent_slots'
      is distinct from '{}'::jsonb
    or jsonb_typeof(p_sheet -> 'coins') is distinct from 'object'
    or jsonb_typeof(p_sheet -> 'equipment') is distinct from 'array'
    or jsonb_typeof(p_sheet -> 'keepsakes') is distinct from 'array'
    or jsonb_typeof(p_sheet -> 'spent_slots') is distinct from 'object'
  then
    raise exception 'an award has a campaign, a key and a sheet {character_id, updated_at, coins, equipment, keepsakes, spent_slots}'
      using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return 'written';
  end if;
  if not exists (
    select 1 from public.seat_characters sc
    join public.campaign_seats c on c.id = sc.seat_id
    where c.campaign_id = p_campaign and sc.character_id = character_
  ) then
    raise exception 'the character does not play in the campaign' using errcode = '22023';
  end if;
  select ch.updated_at into found_stamp from public.characters ch where ch.id = character_ for update;
  if found_stamp is distinct from (p_sheet ->> 'updated_at')::timestamptz then
    return 'stale';
  end if;
  -- A sheet with no things of the story has no list of them, and one with no slots spent does not say so.
  update public.characters ch set data = (ch.data - 'keepsakes' - 'spentSlots')
    || jsonb_build_object('coins', p_sheet -> 'coins', 'equipment', p_sheet -> 'equipment')
    || case when p_sheet -> 'keepsakes' = '[]'::jsonb then '{}'::jsonb
      else jsonb_build_object('keepsakes', p_sheet -> 'keepsakes') end
    || case when p_sheet -> 'spent_slots' = '{}'::jsonb then '{}'::jsonb
      else jsonb_build_object('spentSlots', p_sheet -> 'spent_slots') end
  where ch.id = character_;
  perform public.append_game_event(
    p_campaign, 'ai_gm', null, null, 'award', 'all', null, p_body, p_request_key
  );
  return 'written';
end;
$$;

revoke execute on function public.character_award(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.character_award(uuid, uuid, jsonb, jsonb) to service_role;
