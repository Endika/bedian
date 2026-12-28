-- A campaign has one board of each map: a second one would show the place as nobody ever left it, with its fog closed and
-- its foes back. Two calls at once could both find none and make one each, so the look and the making are one step here,
-- under the lock of the board limit; whoever comes second gets the board there is, with `reused`.
create function public.board_create_once(
  p_campaign_id uuid,
  p_name text,
  p_schema_version int,
  p_snapshot jsonb,
  p_secret jsonb,
  p_background_asset_id uuid,
  p_tokens jsonb,
  p_explored text,
  p_source_map_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_ jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('boards:' || p_campaign_id::text, 0));
  select jsonb_build_object('id', b.id, 'version', b.version, 'reused', true)
    into found_
    from public.boards b
   where b.campaign_id = p_campaign_id and b.source_map_id = p_source_map_id
   order by b.created_at desc
   limit 1;
  return coalesce(found_, public.board_create(p_campaign_id, p_name, p_schema_version, p_snapshot, p_secret,
    p_background_asset_id, p_tokens, p_explored, p_source_map_id));
end;
$$;

revoke execute on function public.board_create_once(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)
  from public, anon, authenticated;
grant execute on function public.board_create_once(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid) to service_role;
