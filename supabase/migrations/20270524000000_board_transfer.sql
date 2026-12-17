-- Moves tokens from one board to another of the same campaign in one step: the group follows the game
-- master to the next scene. The tokens keep their ids, so their light, owner, character, cover and copies
-- (which live in `token_secrets`, keyed by the token) go with them untouched; only the board and the cell
-- change. Both boards are locked, lower id first so that two moves in opposite directions cannot wait for
-- each other, and each must still be at the version the caller saw (40001). The caller also sends the secrets
-- of each board when the lights they carry moved, what the party sees of each board after the change, and
-- nothing is deleted: the tokens of the target stay. Service role only.
create function public.board_apply_transfer(
  p_from uuid,
  p_from_version int,
  p_to uuid,
  p_to_version int,
  p_moves jsonb,
  p_from_secret jsonb,
  p_from_schema int,
  p_to_secret jsonb,
  p_to_schema int,
  p_from_explored text,
  p_from_seen uuid[],
  p_to_explored text,
  p_to_seen uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  moved int;
begin
  if p_from = p_to then
    raise exception 'a board cannot be moved onto itself' using errcode = '22023';
  end if;
  if p_from < p_to then
    perform public.board_lock_at(p_from, p_from_version);
    perform public.board_lock_at(p_to, p_to_version);
  else
    perform public.board_lock_at(p_to, p_to_version);
    perform public.board_lock_at(p_from, p_from_version);
  end if;
  if (select campaign_id from public.boards where id = p_from)
     is distinct from (select campaign_id from public.boards where id = p_to) then
    raise exception 'the boards are of different campaigns' using errcode = 'P0002';
  end if;

  update public.tokens t
     set board_id = p_to, x = m.x, y = m.y, visible_to_party = false
    from jsonb_to_recordset(p_moves) as m (id uuid, x int, y int)
   where t.id = m.id and t.board_id = p_from;
  get diagnostics moved = row_count;
  if moved <> jsonb_array_length(p_moves) then
    raise exception 'no such token' using errcode = 'P0002';
  end if;

  if p_from_secret is not null then
    update public.board_secrets set data = p_from_secret where board_id = p_from;
    update public.boards set schema_version = p_from_schema where id = p_from;
  end if;
  if p_to_secret is not null then
    update public.board_secrets set data = p_to_secret where board_id = p_to;
    update public.boards set schema_version = p_to_schema where id = p_to;
  end if;
  perform public.board_apply_sight(p_from, p_from_explored, p_from_seen);
  perform public.board_apply_sight(p_to, p_to_explored, p_to_seen);
  -- Each moved row touched the version of the board it went to; the source never heard of it. Each board
  -- has changed once, and setting a value that is already there would only make the touch trigger move it again.
  update public.boards set version = p_from_version + 1 where id = p_from and version <> p_from_version + 1;
  update public.boards set version = p_to_version + 1 where id = p_to and version <> p_to_version + 1;
  return jsonb_build_object('from_version', p_from_version + 1, 'to_version', p_to_version + 1);
end;
$$;

revoke execute on function public.board_apply_transfer(
  uuid, int, uuid, int, jsonb, jsonb, int, jsonb, int, text, uuid[], text, uuid[]
) from public, anon, authenticated;
grant execute on function public.board_apply_transfer(
  uuid, int, uuid, int, jsonb, jsonb, int, jsonb, int, text, uuid[], text, uuid[]
) to service_role;
