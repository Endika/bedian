-- An ambient token is a background character: its script is the slug of an entry of the library of
-- ambient scripts, which the Edge Function checks before it writes (the library is data, not a table).
-- Only a token of the ambient side may carry one.
alter table public.tokens
  add column ambient_script text,
  add constraint tokens_ambient_script_slug
    check (ambient_script ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(ambient_script) <= 60),
  add constraint tokens_ambient_script_side
    check (ambient_script is null or side = 'ambient');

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
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, light, visible_to_party, hidden,
    ambient_script
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, false, r.hidden, r.ambient_script
    from jsonb_array_elements(p_tokens) as e (value),
         lateral jsonb_populate_record(null::public.tokens, e.value) r;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

-- A token that leaves the ambient side leaves its script behind.
create or replace function public.board_apply_patch(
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
    set side = p_side, hidden = p_hidden, label = p_label, owner_id = p_owner_id,
        ambient_script = case when p_side = 'ambient' then ambient_script end
    where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;
