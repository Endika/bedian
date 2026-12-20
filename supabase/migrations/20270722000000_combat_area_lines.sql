-- What an effect on the board can tell of a fight (F4b), as far as the record goes: only the checks, with nobody writing it yet. An
-- attack line may name the type of its damage, `damage_type_id`, also when it missed (until now the type travelled only
-- inside `damage`, which a miss does not have), and a new kind of line, `combat_area`, says who cast an area, of what
-- type, of what shape and which cells it covers (`cells`, whole numbers). A line that carries the key or is of the new
-- kind is refused by a reader that does not know it, which would lose that line, so this ships alone: the lines are
-- written by a later version, once the readers of every open tab know them.
-- `game_event_body_ok` is the version of 20270703000000 with the key and the case, `game_events_kind_check` the same
-- list with `combat_area`, and `combat_append_events` the one of 20270614000000 with the same kind in its own list.

create function public.game_event_cells_ok(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'array'
      and jsonb_array_length(p_value) between 1 and 1024
      and not exists (
        select 1 from jsonb_array_elements(p_value) c where not public.game_event_int_between(c, 0, 99999999)
      ),
    false
  );
$$;

revoke execute on function public.game_event_cells_ok(jsonb) from public, anon, authenticated;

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
      else false
    end,
    false
  );
$$;

alter table public.game_events drop constraint game_events_kind_check;
alter table public.game_events add constraint game_events_kind_check
  check (kind in (
    'message', 'narration', 'roll', 'roll_revealed', 'speech', 'combat', 'combat_roll', 'combat_effect', 'session',
    'gm_mode', 'combat_area'
  ));

create or replace function public.combat_append_events(p_campaign uuid, p_events jsonb, p_key uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  events jsonb := coalesce(p_events, '[]'::jsonb);
  e jsonb;
  appended int := 0;
begin
  if jsonb_typeof(events) <> 'array' or jsonb_array_length(events) > 100 then
    raise exception 'the events of a combat are a list of at most 100' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(events) x loop
    if jsonb_typeof(e) <> 'object' or (
      e - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'audience_user_id' - 'body'
        <> '{}'::jsonb
      or e ->> 'kind' is null or e ->> 'kind' not in ('combat', 'combat_roll', 'combat_effect', 'combat_area')
    ) then
      raise exception 'an event that is not of a combat' using errcode = '22023';
    end if;
    perform public.append_game_event(
      p_campaign, e ->> 'actor_kind', (e ->> 'actor_user_id')::uuid, (e ->> 'actor_seat_id')::uuid,
      e ->> 'kind', e ->> 'visibility', (e ->> 'audience_user_id')::uuid, e -> 'body',
      case when appended = 0 then p_key end
    );
    appended := appended + 1;
  end loop;
  return appended;
end;
$$;
