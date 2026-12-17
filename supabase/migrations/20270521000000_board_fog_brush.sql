-- The game master's fog brush: unlike every sight, which only adds to what the party remembers, a brush
-- stroke may make the party forget cells. It replaces the memory of the party wholesale, under the same
-- lock and version check as the other writes of the board, and moves the version once.
create function public.board_apply_fog(p_board_id uuid, p_version int, p_explored text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  insert into public.fog (board_id, group_key, explored)
  values (p_board_id, 'party', p_explored)
  on conflict (board_id, group_key) do update
    set explored = excluded.explored, updated_at = clock_timestamp();
  update public.boards set version = p_version + 1 where id = p_board_id;
  return p_version + 1;
end;
$$;

revoke execute on function public.board_apply_fog(uuid, int, text) from public, anon, authenticated;
grant execute on function public.board_apply_fog(uuid, int, text) to service_role;
