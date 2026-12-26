-- As before, and the line may be of the person who casts from its own sheet, `p_caster`; without one it is of the AI game
-- master. The older callers send four arguments, which still name this function.
drop function public.character_award(uuid, uuid, jsonb, jsonb);
create function public.character_award(
  p_campaign uuid, p_request_key uuid, p_sheet jsonb, p_body jsonb, p_caster uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  character_ uuid := (p_sheet ->> 'character_id')::uuid;
  held jsonb := p_sheet -> 'concentration';
  found_stamp timestamptz;
begin
  if p_campaign is null or p_request_key is null
    or p_sheet - 'character_id' - 'updated_at' - 'coins' - 'equipment' - 'keepsakes' - 'spent_slots' - 'concentration'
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
  if held is not null then
    insert into public.character_concentration (character_id, spell_id, level)
    values (character_, held ->> 'spell_id', (held ->> 'level')::int)
    on conflict (character_id) do update set spell_id = excluded.spell_id, level = excluded.level;
  end if;
  perform public.append_game_event(
    p_campaign, case when p_caster is null then 'ai_gm' else 'person' end, p_caster, null, 'award', 'all', null, p_body, p_request_key
  );
  return 'written';
end;
$$;
revoke execute on function public.character_award(uuid, uuid, jsonb, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.character_award(uuid, uuid, jsonb, jsonb, uuid) to service_role;
