-- A secret door that a token finds is revealed with the move that found it (F5). The move, the marks
-- and the door are one transaction: all of it is written or none. The door is written as the game
-- master writes it when they reveal one by hand, with `board_apply_door`, so the map, the sight and the
-- version of the board move as they do for any door that changes, and the find is public to the whole
-- table by design.
--
-- The marks are written by `board_keep_marks`, which the functions that move a token and mark what it
-- noticed share (a move that provokes attacks will call it too). It is not for any role of the web.
create function public.board_keep_marks(p_board_id uuid, p_token_id uuid, p_marks jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_marks) is distinct from 'array' or jsonb_array_length(p_marks) > 800 then
    raise exception 'the marks are a list of at most 800' using errcode = '22023';
  end if;
  insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc)
  select distinct on (k.zone_id) p_board_id, k.zone_id, p_token_id, k.score, k.dc
  from jsonb_to_recordset(p_marks) as k(zone_id text, score int, dc int)
  order by k.zone_id, k.score desc
  on conflict (board_id, zone_id, token_id) do update
    set score = excluded.score, dc = excluded.dc, noticed_at = now()
    where excluded.score > m.score;
end;
$$;

revoke execute on function public.board_keep_marks(uuid, uuid, jsonb) from public, anon, authenticated, service_role;

-- The same move as in `board_secret_marks`, and what it adds: with `p_snapshot`, `p_secret` and
-- `p_schema_version` (all three or none) the map is replaced, by the one that holds the doors the token
-- found, once the move is made and the marks are kept. A caller that sends none of them is answered
-- and writes exactly as before. The locks are taken in the same order: the record and the turn of the
-- campaign, then (in a combat) the combat, then the board; two moves on the same version cannot both
-- reveal the door, for the second finds the board changed and leaves nothing.
drop function public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int);

create function public.board_move_noticing(
  p_board_id uuid,
  p_token_id uuid,
  p_x int,
  p_y int,
  p_version int,
  p_explored text,
  p_seen uuid[],
  p_marks jsonb,
  p_combat uuid default null,
  p_round int default null,
  p_position int default null,
  p_feet int default null,
  p_snapshot jsonb default null,
  p_secret jsonb default null,
  p_schema_version int default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
  new_version int;
begin
  if (p_snapshot is null) <> (p_secret is null) or (p_snapshot is null) <> (p_schema_version is null) then
    raise exception 'a map to write needs its snapshot, its secret and its schema version' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.turn_state_lock(campaign);
  if p_combat is null then
    new_version := public.board_apply_move(p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen);
  else
    new_version := public.board_apply_move(
      p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen, p_combat, p_round, p_position, p_feet
    );
  end if;
  perform public.board_keep_marks(p_board_id, p_token_id, p_marks);
  if p_snapshot is not null then
    new_version := public.board_apply_door(
      p_board_id, new_version, p_schema_version, p_snapshot, p_secret, p_explored, p_seen
    );
  end if;
  return new_version;
end;
$$;

revoke execute on function
  public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int)
  from public, anon, authenticated;
grant execute on function
  public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int)
  to service_role;
