-- Tokens and the secrets of a board are written by the `board` function alone. The game master's own
-- grants let them insert, update and delete tokens, and write the secrets, straight through the REST API,
-- which skips every rule the function checks (the cell is free, the token lies on the map, the version,
-- what the party sees afterwards). From here the game master only reads them.
drop policy tokens_insert_gm on public.tokens;
drop policy tokens_update_gm on public.tokens;
drop policy tokens_delete_gm on public.tokens;
drop policy board_secrets_gm on public.board_secrets;

revoke insert, update, delete on public.tokens from authenticated;
revoke insert, update, delete on public.board_secrets from authenticated;

-- The game master reads the whole map, and all of it, as before.
create policy board_secrets_select_gm on public.board_secrets
  for select to authenticated
  using (board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id)));
