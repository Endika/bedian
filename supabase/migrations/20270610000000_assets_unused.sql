-- The files of a person that nothing uses any more, so that the server can forget them: a map background that
-- was replaced or whose map was deleted, a portrait that was replaced or removed. A file is in use while a map,
-- a board (which keeps its own copy of the background) or a character points at it. Only ready files that were
-- created before `p_before` are listed: the editor uploads a picture before it saves the map or the portrait
-- that will use it.
create function public.assets_unused(p_owner uuid, p_before timestamptz)
returns table (id uuid, key text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.key
  from public.assets a
  where a.owner_id = p_owner
    and a.status = 'ready'
    and a.created_at < p_before
    and not exists (select 1 from public.maps m where m.background_asset_id = a.id)
    and not exists (select 1 from public.boards b where b.background_asset_id = a.id)
    and not exists (select 1 from public.characters c where c.portrait_asset_id = a.id)
  order by a.created_at, a.id;
$$;

revoke execute on function public.assets_unused(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.assets_unused(uuid, timestamptz) to service_role;
