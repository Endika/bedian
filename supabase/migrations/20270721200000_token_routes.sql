-- The game master marks where a guard patrols (F6). The route of a patrol lives in `token_walks`, where no role
-- of the web reads or writes: only the server sets it, and only the game master is ever told it.

-- `leg` is the step of the round the patrol walks, not the point: a route that does not come back to its start
-- is walked there and back, and its round is twice as long, up to 2 * (20 - 1) = 38 steps.
alter table public.token_walks drop constraint token_walks_leg_check;
alter table public.token_walks add constraint token_walks_leg_check check (leg between 0 and 37);

-- The walk of a round as `20270721000000` has it, and the step each patrol stands at: a place may carry `leg`
-- (the step the patrol walks to next), and one that does not leaves it at 0.
create or replace function public.board_apply_walks(
  p_board_id uuid,
  p_version int,
  p_moves jsonb,
  p_places jsonb,
  p_explored text,
  p_seen uuid[]
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
  answered bigint;
  current_version int;
begin
  if jsonb_typeof(p_moves) is distinct from 'array' or jsonb_array_length(p_moves) > 40
    or jsonb_typeof(p_places) is distinct from 'array' or jsonb_array_length(p_places) > 40
  then
    raise exception 'a walk is a list of at most 40 moves and 40 places' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  answered := (public.turn_state_lock(campaign)).answered_seq;
  select b.version into current_version from public.boards b where b.id = p_board_id for update;
  if exists (select 1 from public.board_secrets s where s.board_id = p_board_id and s.ambient_seq = answered) then
    return current_version;
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  update public.tokens t set x = m.x, y = m.y
    from jsonb_to_recordset(p_moves) as m (id uuid, x int, y int)
    where t.id = m.id and t.board_id = p_board_id;
  insert into public.token_walks as w (token_id, board_id, home_x, home_y, last_x, last_y, leg)
    select k.id, p_board_id, k.home_x, k.home_y, k.last_x, k.last_y, coalesce(k.leg, 0)
    from jsonb_to_recordset(p_places) as k (id uuid, home_x int, home_y int, last_x int, last_y int, leg int)
    join public.tokens t on t.id = k.id and t.board_id = p_board_id
    on conflict (token_id) do update
      set home_x = excluded.home_x, home_y = excluded.home_y, last_x = excluded.last_x, last_y = excluded.last_y,
        leg = excluded.leg;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.board_secrets set ambient_seq = answered where board_id = p_board_id;
  -- Each token moved the version on its own; the board has changed once.
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

-- Sets the route a token patrols, from one to twenty cells [{x, y}, ...], or takes it away with null. The token
-- starts from the first point: the step goes back to 0. A token that has no place yet is given the one it stands
-- on. It changes nothing a player is shown, so the board does not move its version.
create function public.board_set_route(p_board_id uuid, p_token_id uuid, p_route jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  at_x int;
  at_y int;
begin
  select t.x, t.y into at_x, at_y from public.tokens t where t.id = p_token_id and t.board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  if p_route is null then
    update public.token_walks set route = null, leg = 0 where token_id = p_token_id;
    return;
  end if;
  if jsonb_typeof(p_route) is distinct from 'array' or jsonb_array_length(p_route) not between 1 and 20
    or exists (
      select 1 from jsonb_array_elements(p_route) cell
      where jsonb_typeof(cell) is distinct from 'object'
        or (cell ->> 'x') !~ '^[0-9]{1,2}$' or (cell ->> 'y') !~ '^[0-9]{1,2}$'
        or (cell ->> 'x')::int > 59 or (cell ->> 'y')::int > 59
    )
  then
    raise exception 'a route is one to twenty cells of the map' using errcode = '22023';
  end if;
  insert into public.token_walks (token_id, board_id, home_x, home_y, last_x, last_y, route, leg)
    values (p_token_id, p_board_id, at_x, at_y, at_x, at_y, p_route, 0)
    on conflict (token_id) do update set route = excluded.route, leg = 0;
end;
$$;

revoke execute on function public.board_set_route(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.board_set_route(uuid, uuid, jsonb) to service_role;
