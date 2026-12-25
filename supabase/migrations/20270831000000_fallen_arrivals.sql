-- A character keeps its hit points from one campaign to the next, so it can sit at a new table with none left
-- and nobody there would know. The game master is told and may heal it before it plays.

-- Whether a character came to this table with no hit points left. One that fell while playing here lies
-- unconscious, or has its death saves counted, on a board of the campaign: healing it is part of the game.
create function public.arrives_fallen(p_campaign uuid, p_character uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.characters c
     where c.id = p_character and c.data #> '{hitPoints,current}' = to_jsonb(0)
  ) and not exists (
    select 1 from public.tokens t
      join public.boards b on b.id = t.board_id
     where b.campaign_id = p_campaign
       and t.character_id = p_character
       and (t.stable or t.death_failures > 0 or 'unconscious' = any (t.conditions))
  );
$$;

revoke execute on function public.arrives_fallen(uuid, uuid) from public, anon, authenticated;

-- As it was, and each character that came with no hit points says so to the game master alone.
create or replace function public.list_seats(p_campaign uuid)
returns table (
  id uuid,
  controller text,
  "position" int,
  user_id uuid,
  display_name text,
  characters jsonb,
  is_me boolean,
  character_id uuid,
  character_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  is_gm boolean := public.is_campaign_gm(p_campaign);
begin
  if not public.is_campaign_member(p_campaign) then
    raise exception 'only the members of a table list its seats' using errcode = '42501';
  end if;
  return query
  select
    s.id,
    s.controller,
    s.position,
    s.user_id,
    p.display_name,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', sc.character_id,
            'name', case when jsonb_typeof(ch.data -> 'name') = 'string' then ch.data ->> 'name' end,
            'principal', sc.principal
          )
          || case
               when is_gm and public.arrives_fallen(p_campaign, sc.character_id) then '{"fallen":true}'::jsonb
               else '{}'::jsonb
             end
          order by sc.principal desc, sc.created_at, sc.character_id
        )
        from public.seat_characters sc
        join public.characters ch on ch.id = sc.character_id
        where sc.seat_id = s.id
      ),
      '[]'::jsonb
    ),
    coalesce(s.user_id = (select auth.uid()), false),
    pc.character_id,
    case when jsonb_typeof(pc.data -> 'name') = 'string' then pc.data ->> 'name' end
  from public.campaign_seats s
  left join public.profiles p on p.id = s.user_id
  left join lateral (
    select sc.character_id, ch.data
    from public.seat_characters sc
    join public.characters ch on ch.id = sc.character_id
    where sc.seat_id = s.id and sc.principal
  ) pc on true
  where s.campaign_id = p_campaign
  order by s.position;
end;
$$;

-- The most hit points of a sheet are worked out by the application, which sends them: the game master may set
-- those of the party to any number on the board already.
create function public.heal_seat_character(p_seat uuid, p_character uuid, p_hit_points int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm heals who sits at the table' using errcode = '42501';
  end if;
  if p_hit_points is null or p_hit_points not between 1 and 9999
     or not exists (
       select 1 from public.seat_characters where seat_id = p_seat and character_id = p_character
     )
     or not public.arrives_fallen(seat.campaign_id, p_character) then
    raise exception 'only a character that came with no hit points is healed' using errcode = '22023';
  end if;
  perform public.character_set_hit_points(p_character, p_hit_points);
end;
$$;

revoke execute on function public.heal_seat_character(uuid, uuid, int) from public, anon;
grant execute on function public.heal_seat_character(uuid, uuid, int) to authenticated;
