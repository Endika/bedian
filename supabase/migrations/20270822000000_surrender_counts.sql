-- A foe that surrendered counts as beaten for the experience of the adventure, whatever side it is on afterwards.
create or replace function public.campaign_ending(p_campaign uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table ends its adventure' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'ended', (select c.ended_at is not null from public.campaigns c where c.id = p_campaign),
    'beaten', (
      select coalesce(jsonb_agg(t.monster_id order by t.monster_id), '[]'::jsonb)
      from public.tokens t join public.boards b on b.id = t.board_id
      where b.campaign_id = p_campaign and t.monster_id is not null
        and ((t.side = 'foe' and t.hp_current <= 0) or 'surrendered' = any(t.conditions))
    ),
    'party', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'name', ch.data ->> 'name',
            'level', (select sum((k ->> 'level')::int) from jsonb_array_elements(ch.data -> 'classes') k)
          )
          order by s.position, ch.data ->> 'name'
        ),
        '[]'::jsonb
      )
      from public.seat_characters sc
      join public.campaign_seats s on s.id = sc.seat_id
      join public.characters ch on ch.id = sc.character_id
      where s.campaign_id = p_campaign
    )
  );
end;
$$;
