-- Illusory copies of a token (E3.7): Mirror Image, a Simulacrum, a double. The group is shown copies
-- that look the same in every way a person can read them, so the truth cannot sit in `tokens`, which
-- players read: it lives in `token_secrets`, which nobody who is signed in reads or writes, not even
-- the game master. Only the `board` function does, with the service role, and it never sends the
-- truth to a player.
create table public.token_secrets (
  token_id uuid primary key
    constraint token_secrets_token_id_fkey references public.tokens (id) on delete cascade,
  -- The token this one copies. The copies go with the original: an illusion ends with what it copies.
  copy_of uuid not null
    constraint token_secrets_copy_of_fkey references public.tokens (id) on delete cascade,
  check (copy_of <> token_id)
);

create index token_secrets_copy_of_idx on public.token_secrets (copy_of);

-- The foreign key above would drop the secret of a copy and leave the copy standing as a token like any
-- other, so the copies are removed with their original, whatever removes it.
create function public.tokens_remove_copies()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.tokens t
   using public.token_secrets s
   where s.token_id = t.id and s.copy_of = old.id;
  return old;
end;
$$;

revoke execute on function public.tokens_remove_copies() from public, anon, authenticated;

create trigger tokens_remove_copies
  before delete on public.tokens
  for each row execute function public.tokens_remove_copies();

alter table public.token_secrets enable row level security;
revoke all on public.token_secrets from public, anon, authenticated;

-- A batch of tokens may carry `copy_of` on a row, the id of a token of this board that is not itself a
-- copy. The secret is written in the same step as the token, so there is no moment in which a copy
-- exists that anybody could tell from the rest.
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

-- Takes several tokens off a board at once, with one move of the version and the sight of the party
-- worked out without them: the copies of a token go together. Every id must be a token of the board.
create function public.board_apply_remove_many(
  p_board_id uuid,
  p_version int,
  p_token_ids uuid[],
  p_explored text,
  p_seen uuid[]
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed int;
begin
  perform public.board_lock_at(p_board_id, p_version);
  delete from public.tokens
   where board_id = p_board_id and id = any (p_token_ids);
  get diagnostics removed = row_count;
  if removed <> (select count(distinct id) from unnest(p_token_ids) as id) then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

revoke execute on function public.board_apply_remove_many(uuid, int, uuid[], text, uuid[])
  from public, anon, authenticated;
grant execute on function public.board_apply_remove_many(uuid, int, uuid[], text, uuid[])
  to service_role;
