-- The game master sets the townsfolk walking (F6). The walk of a round is marked with the answer of the turn
-- it was done for, so that a step that is tried again does not walk twice. A press of the button walks them
-- each time, so this one clears the mark first, in the same transaction as the walk: a walk that is refused
-- (a board that moved, a failure) takes the clearing with it. It takes the locks as `board_apply_walks`
-- does, the record and the turn of the campaign first and then the board, and then hands the walk to it.
create function public.board_apply_walks_again(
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
begin
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.turn_state_lock(campaign);
  perform 1 from public.boards b where b.id = p_board_id for update;
  update public.board_secrets set ambient_seq = null where board_id = p_board_id;
  return public.board_apply_walks(p_board_id, p_version, p_moves, p_places, p_explored, p_seen);
end;
$$;

revoke execute on function public.board_apply_walks_again(uuid, int, jsonb, jsonb, text, uuid[])
  from public, anon, authenticated;
grant execute on function public.board_apply_walks_again(uuid, int, jsonb, jsonb, text, uuid[])
  to service_role;
