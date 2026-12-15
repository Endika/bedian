-- Boards made before the ambient light stored their maps in schema version 1 or 2. Both copies of the
-- map (the secrets and the snapshot) are brought to version 3, as they would read: the ambient light is
-- dark, as those boards were played, and the ambience of version 1 is none. What a map already has wins.
-- The secrets go first, while `boards.schema_version` still says which boards they are.
update public.board_secrets s
  set data = jsonb_build_object('ambience', '[]'::jsonb, 'ambientLight', 'dark') || s.data
  from public.boards b
  where b.id = s.board_id and b.schema_version < 3;

update public.boards
  set map_snapshot = jsonb_build_object('ambience', '[]'::jsonb, 'ambientLight', 'dark') || map_snapshot,
      schema_version = 3
  where schema_version < 3;

-- Whoever writes the secrets also says which version they are written in, so that the version of the
-- board can never fall behind what it holds. Without a map to write the version is left alone.
drop function public.board_apply_remove(uuid, uuid, int, jsonb, text, uuid[]);

create function public.board_apply_remove(
  p_board_id uuid,
  p_token_id uuid,
  p_version int,
  p_secret jsonb,
  p_schema_version int,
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
    update public.boards set schema_version = p_schema_version where id = p_board_id;
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function public.board_apply_remove(uuid, uuid, int, jsonb, int, text, uuid[])
  from public, anon, authenticated;
grant execute on function public.board_apply_remove(uuid, uuid, int, jsonb, int, text, uuid[])
  to service_role;
