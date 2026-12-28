-- What a spell of concentration does turn after turn is kept in the same step that casts it, so neither is left without the
-- other. The version of 20270909000000 whose concentration may carry it.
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
      -- After the row above: what the spell before it did goes with that one.
      if e -> 'concentration' ? 'lasting' then
        insert into public.lasting_effects (token_id, effect)
        select t.id, e #> '{concentration,lasting}' from public.tokens t
        where t.character_id = (e ->> 'character_id')::uuid and t.board_id = p_board
          and not exists (select 1 from public.token_secrets s where s.token_id = t.id and s.copy_of is not null)
        on conflict (token_id) do update set effect = excluded.effect;
      end if;
    end if;
  end loop;
end;
$$;
