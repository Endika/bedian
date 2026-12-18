-- Of these files of a person, the ones that nothing uses any more: the picture the person has just taken off a map
-- or a character. Unlike `assets_unused` it has no grace period, because the caller names the files it dropped
-- itself; it still lists only ready files of that owner that no map, board (which keeps its own copy of the
-- background) or character points at, so a name that is wrong or foreign lists nothing. Keep the three checks in
-- step with `assets_unused`.
create function public.assets_unused_among(p_owner uuid, p_ids uuid[])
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
    and a.id = any (p_ids)
    and not exists (select 1 from public.maps m where m.background_asset_id = a.id)
    and not exists (select 1 from public.boards b where b.background_asset_id = a.id)
    and not exists (select 1 from public.characters c where c.portrait_asset_id = a.id)
  order by a.created_at, a.id;
$$;

revoke execute on function public.assets_unused_among(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.assets_unused_among(uuid, uuid[]) to service_role;
