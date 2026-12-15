-- Placing is always a batch: a token is a batch of one. The whole batch is written or none of it (one
-- transaction, and the limit of tokens of a board refuses it as a whole), the party's sight is worked
-- out once with every token there, and the board moves one version, however many tokens came.
drop function public.board_apply_place(uuid, int, jsonb, text, uuid[]);

create function public.board_apply_place_many(
  p_board_id uuid,
  p_version int,
  p_tokens jsonb,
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
    from jsonb_array_elements(p_tokens) as e (value),
         lateral jsonb_populate_record(null::public.tokens, e.value) r;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  -- Each row moved the version on its own; the board has changed once. Setting a value that is
  -- already there would only make the touch trigger move it again.
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

revoke execute on function public.board_apply_place_many(uuid, int, jsonb, text, uuid[])
  from public, anon, authenticated;
grant execute on function public.board_apply_place_many(uuid, int, jsonb, text, uuid[])
  to service_role;
