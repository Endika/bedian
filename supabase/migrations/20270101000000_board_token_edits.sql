-- The game master places, removes and changes the tokens of a board. Like the moves, each write locks the
-- board, refuses a version other than the one the caller saw (40001), records what the party sees and
-- answers the new version. They run as the service role only, after the `board` function has checked
-- that the person is the game master.

-- Locks the board and checks its version; the first step of every write below.
create function public.board_lock_at(p_board_id uuid, p_version int)
returns void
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
end;
$$;

create function public.board_apply_place(
  p_board_id uuid,
  p_version int,
  p_token jsonb,
  p_explored text,
  p_seen uuid[]
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  insert into public.tokens (
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, light, visible_to_party, hidden
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, false, r.hidden
    from jsonb_populate_record(null::public.tokens, p_token) r;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

-- `p_secret` is the whole map without the light the token carried, or null when it carried none.
create function public.board_apply_remove(
  p_board_id uuid,
  p_token_id uuid,
  p_version int,
  p_secret jsonb,
  p_explored text,
  p_seen uuid[]
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  delete from public.tokens where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  if p_secret is not null then
    update public.board_secrets set data = p_secret where board_id = p_board_id;
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

create function public.board_apply_patch(
  p_board_id uuid,
  p_token_id uuid,
  p_side text,
  p_hidden boolean,
  p_label text,
  p_owner_id uuid,
  p_version int,
  p_explored text,
  p_seen uuid[]
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens
    set side = p_side, hidden = p_hidden, label = p_label, owner_id = p_owner_id
    where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function
  public.board_lock_at(uuid, int),
  public.board_apply_place(uuid, int, jsonb, text, uuid[]),
  public.board_apply_remove(uuid, uuid, int, jsonb, text, uuid[]),
  public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[])
  from public, anon, authenticated;
grant execute on function
  public.board_apply_place(uuid, int, jsonb, text, uuid[]),
  public.board_apply_remove(uuid, uuid, int, jsonb, text, uuid[]),
  public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[])
  to service_role;
