-- A token that is pasted keeps how hard it is to notice: `board_apply_place_many` is the version of 20270613000000 that
-- also writes `notice_dc`.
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
    light, visible_to_party, hidden, ambient_script, monster_id, hp_current, hp_max, bars, border_color,
    conditions, exhaustion, death_successes, death_failures, stable, notice_dc
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, coalesce(r.darkvision_feet, 0), r.light, false, r.hidden, r.ambient_script, r.monster_id,
         r.hp_current, r.hp_max, coalesce(r.bars, '[null,null,null]'::jsonb), r.border_color,
         coalesce(r.conditions, '{}'), coalesce(r.exhaustion, 0), coalesce(r.death_successes, 0),
         coalesce(r.death_failures, 0), coalesce(r.stable, false), r.notice_dc
    from jsonb_array_elements(p_tokens) as e (value),
         lateral jsonb_populate_record(null::public.tokens, e.value) r;
  insert into public.token_secrets (token_id, copy_of)
  select (e.value ->> 'id')::uuid, (e.value ->> 'copy_of')::uuid
    from jsonb_array_elements(p_tokens) as e (value)
   where e.value ->> 'copy_of' is not null;
  if exists (
    select 1
      from public.token_secrets s
      join public.tokens original on original.id = s.copy_of
     where s.token_id in (select (e.value ->> 'id')::uuid from jsonb_array_elements(p_tokens) as e (value))
       and (original.board_id <> p_board_id
            or exists (select 1 from public.token_secrets of_copy where of_copy.token_id = original.id))
  ) then
    raise exception 'a copy is of a token of this board that is not a copy' using errcode = '22023';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  -- Each row moved the version on its own; the board has changed once. Setting a value that is
  -- already there would only make the touch trigger move it again.
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;
