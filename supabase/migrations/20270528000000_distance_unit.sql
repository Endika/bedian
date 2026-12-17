-- The distance unit of a table. The rules and the board keep their distances in feet; the unit only
-- decides what a table is shown and what its people type. Only the gm changes it, through
-- set_campaign_settings, like the rest of the settings.

alter table public.campaigns
  add column distance_unit text not null default 'm',
  add constraint campaigns_distance_unit_check check (distance_unit in ('m', 'ft'));

-- The signature grows, which create or replace cannot do. A call that leaves the unit out keeps the
-- stored one, so a client from before this migration goes on working while the two deploy apart.
drop function public.set_campaign_settings(uuid, text, text, text[], text[], boolean);

-- Returns the stored settings as one jsonb object:
-- {"play_mode": text, "gm_mode": text, "lines": text[], "veils": text[], "romance": boolean,
--  "distance_unit": text}.
create function public.set_campaign_settings(
  p_campaign uuid,
  p_play_mode text,
  p_gm_mode text,
  p_lines text[],
  p_veils text[],
  p_romance boolean,
  p_distance_unit text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored jsonb;
begin
  if p_play_mode is null or p_gm_mode is null or p_lines is null or p_veils is null
    or p_romance is null or not public.is_campaign_gm(p_campaign)
  then
    raise exception 'only the gm of a table changes its settings' using errcode = '42501';
  end if;
  update public.campaigns set
    play_mode = p_play_mode,
    gm_mode = p_gm_mode,
    lines = public.clean_table_list(p_lines),
    veils = public.clean_table_list(p_veils),
    romance = p_romance,
    distance_unit = coalesce(p_distance_unit, distance_unit)
  where id = p_campaign
  returning jsonb_build_object(
    'play_mode', play_mode, 'gm_mode', gm_mode, 'lines', lines, 'veils', veils, 'romance', romance,
    'distance_unit', distance_unit
  ) into stored;
  return stored;
end;
$$;

revoke execute on function public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text)
  from public, anon;
grant execute on function public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text)
  to authenticated;

-- The return type grows, which create or replace cannot do.
drop function public.export_campaigns();

create function public.export_campaigns()
returns table (
  id uuid,
  title text,
  profile_id text,
  kind text,
  created_at timestamptz,
  role text,
  member_count int,
  owned_by_you boolean,
  play_mode text,
  gm_mode text,
  lines text[],
  veils text[],
  romance boolean,
  distance_unit text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.title,
    c.profile_id,
    c.kind,
    c.created_at,
    me.role,
    (select count(*)::int from public.campaign_members m where m.campaign_id = c.id),
    c.owner_id = (select auth.uid()),
    c.play_mode,
    c.gm_mode,
    c.lines,
    c.veils,
    c.romance,
    c.distance_unit
  from public.campaign_members me
  join public.campaigns c on c.id = me.campaign_id
  where me.user_id = (select auth.uid())
  order by c.created_at, c.id;
$$;

revoke execute on function public.export_campaigns() from public, anon;
grant execute on function public.export_campaigns() to authenticated;
