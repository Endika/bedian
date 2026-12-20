-- How hard it is for the party to notice a token that hides (F5). `tokens.hidden` also means "not yet time for it",
-- so a hidden token with no difficulty is never noticed; with one, a character of the party that walks near it
-- makes a passive check against it as against a zone of the map, and what it made of it is kept in
-- `board_secret_marks`, under the id of the token as the id of the zone. The server alone writes and reads the
-- column: players hold no grant on it, and the `board` function tells them `null` of every token.
alter table public.tokens
  add column notice_dc int,
  add constraint tokens_notice_dc_check check (notice_dc between 1 and 30);

-- Sets the difficulty to notice a token, or takes it away with null, and forgets what the characters made of it
-- until now: a creature that hides again, with another difficulty, is looked for again. Only the server calls
-- this, after it has checked that the person is the game master of the board.
create function public.board_apply_notice_dc(p_board_id uuid, p_version int, p_token_id uuid, p_dc int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens set notice_dc = p_dc where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  delete from public.board_secret_marks where board_id = p_board_id and zone_id = p_token_id::text;
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function public.board_apply_notice_dc(uuid, int, uuid, int) from public, anon, authenticated;
grant execute on function public.board_apply_notice_dc(uuid, int, uuid, int) to service_role;
