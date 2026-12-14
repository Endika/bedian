-- A new board takes the tokens of its map, as `public.tokens` keeps them, and what the party sees of it from
-- the start. The caller has already checked that the person is the game master of the campaign.
-- It answers the version once the tokens are in, as each one moved it.

drop function public.board_create(uuid, text, int, jsonb, jsonb, uuid);

create function public.board_create(
  p_campaign_id uuid,
  p_name text,
  p_schema_version int,
  p_snapshot jsonb,
  p_secret jsonb,
  p_background_asset_id uuid,
  p_tokens jsonb,
  p_explored text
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
  insert into public.tokens (
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, light, visible_to_party, hidden
  )
  select r.id, created.id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, r.visible_to_party, r.hidden
    from jsonb_populate_recordset(null::public.tokens, p_tokens) r;
  insert into public.fog (board_id, group_key, explored) values (created.id, 'party', p_explored);
  return jsonb_build_object('id', created.id, 'version', (select version from public.boards where id = created.id));
end;
$$;

revoke execute on function public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text) to service_role;
