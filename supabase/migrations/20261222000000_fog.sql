-- What a group of the table has ever seen of a board. The cells are a bitset, one bit per cell by
-- `y * width + x`, kept as base64 (150 bytes for a 40 by 30 map). The whole party shares one group,
-- 'party', as virtual tabletops do; a table that splits its party into groups of sight adds a key.
create table public.fog (
  board_id uuid not null references public.boards (id) on delete cascade,
  group_key text not null check (group_key ~ '^[a-z][a-z0-9_-]{0,31}$'),
  -- 60 by 60 cells at most, which is 450 bytes and 600 characters of base64.
  explored text not null check (char_length(explored) <= 600 and explored ~ '^[A-Za-z0-9+/]*={0,2}$'),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (board_id, group_key)
);

alter table public.fog enable row level security;

-- Nobody writes it but the board functions below, which run as the owner for the service role.
revoke all on public.fog from public, anon, authenticated;
grant select on public.fog to authenticated;

-- A member of the campaign reads the memory of the group they play in, and the game master that of every one.
-- With a single group that is the whole party's.
create policy fog_select_member on public.fog
  for select to authenticated
  using (
    board_id in (select b.id from public.boards b where b.campaign_id in (select public.my_campaign_ids()))
    and (
      group_key = 'party'
      or board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id))
    )
  );

-- The union of two memories. It never takes a bit away, so a stale write cannot make the party forget.
-- A stored memory of another length (the map changed size) gives way to the new one.
create function public.fog_union(p_stored text, p_seen text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  stored bytea;
  seen bytea := decode(p_seen, 'base64');
begin
  if p_stored is null then
    return p_seen;
  end if;
  stored := decode(p_stored, 'base64');
  if length(stored) <> length(seen) then
    return p_seen;
  end if;
  for i in 0 .. length(seen) - 1 loop
    seen := set_byte(seen, i, get_byte(seen, i) | get_byte(stored, i));
  end loop;
  return encode(seen, 'base64');
end;
$$;

-- What the server worked out after a change: adds what the party sees now to the memory and says which
-- foes and neutrals the party sees, nothing more. Called inside the board lock of the two functions below.
create function public.board_apply_sight(p_board_id uuid, p_explored text, p_seen uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.fog (board_id, group_key, explored)
  values (p_board_id, 'party', public.fog_union(null, p_explored))
  on conflict (board_id, group_key) do update
    set explored = public.fog_union(public.fog.explored, excluded.explored),
        updated_at = clock_timestamp();
  update public.tokens t
    set visible_to_party = t.id = any(coalesce(p_seen, '{}'))
    where t.board_id = p_board_id
      and t.side in ('foe', 'neutral')
      and t.visible_to_party is distinct from (t.id = any(coalesce(p_seen, '{}')));
end;
$$;

drop function public.board_apply_move(uuid, uuid, int, int, int);
drop function public.board_apply_door(uuid, int, int, jsonb, jsonb);

create function public.board_apply_move(
  p_board_id uuid,
  p_token_id uuid,
  p_x int,
  p_y int,
  p_version int,
  p_explored text,
  p_seen uuid[]
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_version int;
begin
  select version into current_version from public.boards where id = p_board_id for update;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  update public.tokens set x = p_x, y = p_y where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

create function public.board_apply_door(
  p_board_id uuid,
  p_version int,
  p_schema_version int,
  p_snapshot jsonb,
  p_secret jsonb,
  p_explored text,
  p_seen uuid[]
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_version int;
begin
  select version into current_version from public.boards where id = p_board_id for update;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  update public.boards set map_snapshot = p_snapshot, schema_version = p_schema_version where id = p_board_id;
  update public.board_secrets set data = p_secret where board_id = p_board_id;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function
  public.fog_union(text, text),
  public.board_apply_sight(uuid, text, uuid[]),
  public.board_apply_move(uuid, uuid, int, int, int, text, uuid[]),
  public.board_apply_door(uuid, int, int, jsonb, jsonb, text, uuid[])
  from public, anon, authenticated;
grant execute on function
  public.board_apply_move(uuid, uuid, int, int, int, text, uuid[]),
  public.board_apply_door(uuid, int, int, jsonb, jsonb, text, uuid[])
  to service_role;
