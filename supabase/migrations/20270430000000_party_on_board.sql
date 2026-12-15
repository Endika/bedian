-- The party on the board (E3.7). A token made from a character carries what its sheet says about the
-- creature: how far it sees in the dark. The party's sight reads it, so the table never opens the
-- sheets of the characters to the web: the board function reads them with the service role and
-- writes only this number.
alter table public.tokens
  add column darkvision_feet int not null default 0 check (darkvision_feet between 0 and 1000);

create or replace function public.board_apply_place_many(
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
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, darkvision_feet,
    light, visible_to_party, hidden, ambient_script
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, coalesce(r.darkvision_feet, 0), r.light, false, r.hidden, r.ambient_script
    from jsonb_array_elements(p_tokens) as e (value),
         lateral jsonb_populate_record(null::public.tokens, e.value) r;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  -- Each row moved the version on its own; the board has changed once. Setting a value that is
  -- already there would only make the touch trigger move it again.
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;
