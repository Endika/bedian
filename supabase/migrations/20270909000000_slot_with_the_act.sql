-- A spell spends its slot, starts its concentration and does what it does in one step: a sheet change may carry the slot
-- and the concentration, and the lines of an act may tell the spell. `slot` says how many were spent when the act was
-- worked out: with another count now, nothing is written and `BD003` asks for the act to be worked out again.
create function public.character_spend_slot(p_character uuid, p_slot jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  key_ text := p_slot ->> 'key';
  spent int;
begin
  if key_ is null or key_ !~ '^([1-9]|pact|free-[a-z0-9-]{1,60})$'
    or not public.game_event_int_between(p_slot -> 'was', 0, 100)
    or p_slot - 'key' - 'was' <> '{}'::jsonb
  then
    raise exception 'a slot is {key, was}' using errcode = '22023';
  end if;
  select coalesce((ch.data #>> array['spentSlots', key_])::int, 0) into spent
  from public.characters ch where ch.id = p_character for update;
  if spent is distinct from (p_slot ->> 'was')::int then
    raise exception 'the slots have changed' using errcode = 'BD003';
  end if;
  update public.characters ch set data = jsonb_set(
    ch.data, '{spentSlots}', coalesce(ch.data -> 'spentSlots', '{}'::jsonb) || jsonb_build_object(key_, spent + 1)
  )
  where ch.id = p_character;
end;
$$;

revoke execute on function public.character_spend_slot(uuid, jsonb) from public, anon, authenticated;

-- The version of 20270825000000 with the slot and the concentration.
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
    if jsonb_typeof(e) <> 'object' or e - 'character_id' - 'current' - 'temporary' - 'use' - 'slot' - 'concentration' <> '{}'::jsonb then
      raise exception 'a sheet change is {character_id, current, temporary, use, slot, concentration}' using errcode = '22023';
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
    if e ? 'slot' then
      perform public.character_spend_slot((e ->> 'character_id')::uuid, e -> 'slot');
    end if;
    if e ? 'concentration' then
      insert into public.character_concentration (character_id, spell_id, level)
      values (
        (e ->> 'character_id')::uuid, e #>> '{concentration,spell_id}', (e #>> '{concentration,level}')::int
      )
      on conflict (character_id) do update set spell_id = excluded.spell_id, level = excluded.level;
    end if;
  end loop;
end;
$$;

-- The version of 20270722000000 that also takes the line of a spell.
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
      or e ->> 'kind' is null or e ->> 'kind' not in ('combat', 'combat_roll', 'combat_effect', 'combat_area', 'award')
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
