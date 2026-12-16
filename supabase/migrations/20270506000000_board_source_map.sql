-- A board made from a map of the game master's library remembers which map it came from, so that
-- going to a place of the dossier finds the board that already is that place instead of copying the map
-- again. It is a plain reference with no foreign key: maps belong to an account and may be deleted, and the
-- board is a copy that must outlive them. Boards made before this one keep it null.
-- Like the name, only `board_create` writes it: the game master's own grants on `boards` do not include it.
alter table public.boards add column source_map_id uuid;

create index boards_campaign_source_map_idx on public.boards (campaign_id, source_map_id);

drop function public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text);

create function public.board_create(
  p_campaign_id uuid,
  p_name text,
  p_schema_version int,
  p_snapshot jsonb,
  p_secret jsonb,
  p_background_asset_id uuid,
  p_tokens jsonb,
  p_explored text,
  p_source_map_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  created public.boards;
begin
  insert into public.boards (campaign_id, name, map_snapshot, schema_version, background_asset_id, source_map_id)
  values (p_campaign_id, p_name, p_snapshot, p_schema_version, p_background_asset_id, p_source_map_id)
  returning * into created;
  insert into public.board_secrets (board_id, data) values (created.id, p_secret);
  insert into public.tokens (
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, light, visible_to_party, hidden
  )
  select r.id, created.id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, r.visible_to_party, r.hidden
    from jsonb_populate_recordset(null::public.tokens, p_tokens) r;
  insert into public.fog (board_id, group_key, explored) values (created.id, 'party', p_explored);
  update public.campaigns set active_board_id = created.id
    where id = p_campaign_id and active_board_id is null;
  return jsonb_build_object('id', created.id, 'version', (select version from public.boards where id = created.id));
end;
$$;

revoke execute on function public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)
  from public, anon, authenticated;
grant execute on function public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid) to service_role;
