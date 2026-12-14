-- A board has a name, which the table lists and the game master reads as the place of the scene. It is
-- written only by `board_create`, which the `board` function calls with the service role: the game
-- master's own grants on `boards` do not include it, so it cannot be renamed or given a bad name from the browser.
alter table public.boards
  add column name text not null default 'Tablero'
  check (char_length(name) between 1 and 60 and name = btrim(name) and name !~ '[[:cntrl:]]');

-- Makes a board of a campaign from a map: what players may see of it, the whole map for the game master
-- and the server, and the background if there is one, in one step. The caller has already checked that
-- the person is the game master of the campaign. Answers the id and the version of the new board.
create function public.board_create(
  p_campaign_id uuid,
  p_name text,
  p_schema_version int,
  p_snapshot jsonb,
  p_secret jsonb,
  p_background_asset_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  created public.boards;
begin
  insert into public.boards (campaign_id, name, map_snapshot, schema_version, background_asset_id)
  values (p_campaign_id, p_name, p_snapshot, p_schema_version, p_background_asset_id)
  returning * into created;
  insert into public.board_secrets (board_id, data) values (created.id, p_secret);
  return jsonb_build_object('id', created.id, 'version', created.version);
end;
$$;

revoke execute on function public.board_create(uuid, text, int, jsonb, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.board_create(uuid, text, int, jsonb, jsonb, uuid) to service_role;
