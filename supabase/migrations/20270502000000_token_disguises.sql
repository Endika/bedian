-- Disguises (E3.7): a token shows the group another name and side (the innkeeper) while it is something
-- else (a doppelganger). `tokens` holds what the group is shown, since players read it; the truth is
-- the one of `token_secrets`, which nobody who is signed in reads or writes. «Reveal» swaps them back
-- and drops the secret. Only a foe or a neutral may wear a disguise or be taken for one, so what
-- the policy of `tokens` says about a side stays right for the cover.
alter table public.token_secrets
  alter column copy_of drop not null,
  add column real_label text
    check (real_label is null or (char_length(real_label) between 1 and 40 and real_label !~ '[[:cntrl:]]')),
  add column real_side text check (real_side in ('foe', 'neutral')),
  add constraint token_secrets_one_kind check (num_nonnulls(copy_of, real_label) = 1),
  add constraint token_secrets_disguise_whole check ((real_label is null) = (real_side is null));

-- Puts a cover on a token, or takes it off. `p_label` and `p_side` are what the group is shown from now
-- on. With `p_real_label` the token wears a disguise and the truth is kept; without it the token is
-- as it is. A token that is a copy, or has copies, wears none.
create function public.board_apply_cover(
  p_board_id uuid,
  p_version int,
  p_token_id uuid,
  p_label text,
  p_side text,
  p_real_label text,
  p_real_side text,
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
    insert into public.token_secrets (token_id, real_label, real_side)
    values (p_token_id, p_real_label, p_real_side)
    on conflict (token_id) do update
      set real_label = excluded.real_label, real_side = excluded.real_side;
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

revoke execute on function public.board_apply_cover(uuid, int, uuid, text, text, text, text, text, uuid[])
  from public, anon, authenticated;
grant execute on function public.board_apply_cover(uuid, int, uuid, text, text, text, text, text, uuid[])
  to service_role;
