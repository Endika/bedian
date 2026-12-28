-- The metamagic of a spell is paid with the act that casts it, a point at a time. The version of 20270909000000 with the
-- sorcery points.
create or replace function public.character_spend_slot(p_character uuid, p_slot jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  key_ text := p_slot ->> 'key';
  spent int;
begin
  if key_ is null or key_ !~ '^([1-9]|pact|sorcery-points|free-[a-z0-9-]{1,60})$'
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
