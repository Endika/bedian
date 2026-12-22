-- The picture a disguise shows. It is the name of a stock portrait, which the server checks against its
-- list, and it is kept with the secret: players are told it by the server as the portrait of the token.
alter table public.token_secrets
  add column cover_portrait text
    check (cover_portrait is null or cover_portrait ~ '^(creature:)?[a-z0-9-]{1,60}$'),
  add constraint token_secrets_portrait_of_disguise check (cover_portrait is null or real_label is not null);

drop function public.board_apply_cover(uuid, int, uuid, text, text, text, text, text, uuid[]);

-- As it was, with the picture of the cover. `p_portrait` comes last and may be left out, so that a server that
-- knows no pictures goes on working.
create function public.board_apply_cover(
  p_board_id uuid,
  p_version int,
  p_token_id uuid,
  p_label text,
  p_side text,
  p_real_label text,
  p_real_side text,
  p_explored text,
  p_seen uuid[],
  p_portrait text default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  if p_real_label is not null and (
    exists (select 1 from public.token_secrets s where s.token_id = p_token_id and s.copy_of is not null)
    or exists (select 1 from public.token_secrets s where s.copy_of = p_token_id)
  ) then
    raise exception 'a token with copies, or a copy, wears no disguise' using errcode = '22023';
  end if;
  update public.tokens set label = p_label, side = p_side
   where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  if p_real_label is null then
    delete from public.token_secrets where token_id = p_token_id and copy_of is null;
  else
    insert into public.token_secrets (token_id, real_label, real_side, cover_portrait)
    values (p_token_id, p_real_label, p_real_side, p_portrait)
    on conflict (token_id) do update
      set real_label = excluded.real_label, real_side = excluded.real_side,
          cover_portrait = excluded.cover_portrait;
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

revoke execute on function public.board_apply_cover(uuid, int, uuid, text, text, text, text, text, uuid[], text)
  from public, anon, authenticated;
grant execute on function public.board_apply_cover(uuid, int, uuid, text, text, text, text, text, uuid[], text)
  to service_role;
