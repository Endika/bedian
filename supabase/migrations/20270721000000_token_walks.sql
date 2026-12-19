-- The townsfolk walk by themselves (F6). Where a wanderer was put, the cell its walk left it on and, for the
-- patrols to come, the route it follows are kept here, one row for each token. Nothing of this is for a
-- browser: no role of the web can read or write the table, it is not published to Realtime, and a player
-- is never told where a character wanders around nor how it patrols, only where it stands while the
-- party sees it.
create table public.token_walks (
  token_id uuid primary key references public.tokens (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  home_x int not null check (home_x between 0 and 59),
  home_y int not null check (home_y between 0 and 59),
  last_x int not null check (last_x between 0 and 59),
  last_y int not null check (last_y between 0 and 59),
  -- The cells a patrol goes through, [{x, y}, ...]: from one to twenty, or null for none.
  route jsonb check (
    route is null or (jsonb_typeof(route) = 'array' and jsonb_array_length(route) between 1 and 20)
  ),
  -- The point of the route it walks to next.
  leg int not null default 0 check (leg between 0 and 19)
);

create index token_walks_board_idx on public.token_walks (board_id);

alter table public.token_walks enable row level security;
revoke all on public.token_walks from public, anon, authenticated;

-- The answer of the table that the townsfolk of a board last walked for: the `answered_seq` of its turn. A
-- step that is tried again, or asked again with «Reintentar», finds it already walked for.
alter table public.board_secrets add column ambient_seq bigint;

-- The walk of one round, in one transaction: the moves of the townsfolk, what each wanderer is to remember,
-- what the party sees with them where they are now and the answer it was done for. `p_moves` is
-- [{id, x, y}] and `p_places` [{id, home_x, home_y, last_x, last_y}], at most 40 each. The board moves
-- exactly one version, whether somebody moved or not, so that the version, the notice and the answer to a
-- player say nothing of who walked out of their sight. Done for the answer the turn stands at, it changes
-- nothing and answers the version as it is. The locks are taken as the other writes of a board take them:
-- the record and the turn of the campaign first, then the board.
create function public.board_apply_walks(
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
  insert into public.token_walks as w (token_id, board_id, home_x, home_y, last_x, last_y)
    select k.id, p_board_id, k.home_x, k.home_y, k.last_x, k.last_y
    from jsonb_to_recordset(p_places) as k (id uuid, home_x int, home_y int, last_x int, last_y int)
    join public.tokens t on t.id = k.id and t.board_id = p_board_id
    on conflict (token_id) do update
      set home_x = excluded.home_x, home_y = excluded.home_y, last_x = excluded.last_x, last_y = excluded.last_y;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.board_secrets set ambient_seq = answered where board_id = p_board_id;
  -- Each token moved the version on its own; the board has changed once.
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

revoke execute on function public.board_apply_walks(uuid, int, jsonb, jsonb, text, uuid[])
  from public, anon, authenticated;
grant execute on function public.board_apply_walks(uuid, int, jsonb, jsonb, text, uuid[])
  to service_role;
