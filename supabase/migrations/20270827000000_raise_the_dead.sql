-- A token that is given hit points by hand is up: it keeps no death saves, and one that had died lives again.
create or replace function public.board_apply_patch(
  p_board_id uuid,
  p_token_id uuid,
  p_side text,
  p_hidden boolean,
  p_label text,
  p_owner_id uuid,
  p_version int,
  p_explored text,
  p_seen uuid[],
  p_hp_current int,
  p_hp_max int,
  p_conditions text[],
  p_exhaustion int
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens
    set side = p_side, hidden = p_hidden, label = p_label, owner_id = p_owner_id,
        ambient_script = case when p_side = 'ambient' then ambient_script end,
        hp_current = p_hp_current, hp_max = p_hp_max,
        conditions = p_conditions, exhaustion = p_exhaustion,
        death_successes = case when p_hp_current > 0 then 0 else death_successes end,
        death_failures = case when p_hp_current > 0 then 0 else death_failures end,
        stable = stable and coalesce(p_hp_current, 0) <= 0
    where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;
