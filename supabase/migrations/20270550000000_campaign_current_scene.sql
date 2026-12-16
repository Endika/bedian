-- The scene of the dossier the group is playing now, so that the table can say where it left off. It is a
-- plain reference with no foreign key: scenes live inside the dossier, which the game master edits freely,
-- so a scene may be gone while the reference stays; the reader treats one it does not find as none.
-- Only `campaign_set_current_scene` writes it: the grants of the table do not include it.
alter table public.campaigns add column current_scene_id uuid;

create function public.campaign_set_current_scene(p_campaign uuid, p_scene uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a campaign says where the group is' using errcode = '42501';
  end if;
  update public.campaigns set current_scene_id = p_scene where id = p_campaign;
end;
$$;

revoke execute on function public.campaign_set_current_scene(uuid, uuid) from public, anon;
grant execute on function public.campaign_set_current_scene(uuid, uuid) to authenticated;
