-- Campaign dossiers (E4.1). What the game master knows about a campaign and the group does not,
-- secrets included. Only the gm of a campaign reads it, and it is written only through dossier_save.

create table public.campaign_dossiers (
  campaign_id uuid primary key references public.campaigns (id) on delete cascade,
  -- The client keeps the dossier to 24 KB of JSON; the text form of a jsonb is a little longer than
  -- that (a space after every colon and comma), so this leaves it that room and stops no more.
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32768),
  version int not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

alter table public.campaign_dossiers enable row level security;

revoke all on public.campaign_dossiers from public, anon, authenticated;
grant select on public.campaign_dossiers to authenticated;

create policy campaign_dossiers_select_gm on public.campaign_dossiers
  for select to authenticated
  using (public.is_campaign_gm(campaign_id));

-- Saves the dossier and returns its new version. `p_version` is the version the caller read, or 0 when
-- there was none; if someone saved in between, nothing is written and the answer is 40001.
create function public.dossier_save(p_campaign uuid, p_data jsonb, p_version int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored int;
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a campaign keeps its dossier' using errcode = '42501';
  end if;
  if p_data is null or p_version is null or p_version < 0 then
    raise exception 'a dossier and the version read are required' using errcode = '22023';
  end if;
  if p_version = 0 then
    insert into public.campaign_dossiers (campaign_id, data)
    values (p_campaign, p_data)
    on conflict (campaign_id) do nothing
    returning version into stored;
  else
    update public.campaign_dossiers
    set data = p_data, version = version + 1, updated_at = now()
    where campaign_id = p_campaign and version = p_version
    returning version into stored;
  end if;
  if stored is null then
    raise exception 'the dossier changed since it was read' using errcode = '40001';
  end if;
  return stored;
end;
$$;

-- The dossiers of the campaigns the caller runs, for the export of their data.
create function public.export_dossiers()
returns table (campaign_id uuid, data jsonb, version int, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.campaign_id, d.data, d.version, d.updated_at
  from public.campaign_dossiers d
  where public.is_campaign_gm(d.campaign_id)
  order by d.updated_at, d.campaign_id;
$$;

revoke execute on function public.dossier_save(uuid, jsonb, int), public.export_dossiers()
  from public, anon;
grant execute on function public.dossier_save(uuid, jsonb, int), public.export_dossiers()
  to authenticated;

comment on column public.campaign_dossiers.data is
  'Free text written by the gm; may name real people. Exported with the account (export_dossiers) and deleted with the campaign.';
