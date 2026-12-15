-- The proposals and the narrations of the campaigns the caller runs, for the export of their data.
-- Both are written by the gm's tool (the model's text and the gm's corrections) and are deleted with
-- the campaign; a player's export needs neither, since `names` holds the labels of tokens, never the
-- display name of a person.
create function public.export_gm_proposals()
returns setof public.gm_proposals
language sql
stable
security definer
set search_path = ''
as $$
  select p.*
  from public.gm_proposals p
  where public.is_campaign_gm(p.campaign_id)
  order by p.created_at, p.id;
$$;

create function public.export_table_narrations()
returns setof public.table_narrations
language sql
stable
security definer
set search_path = ''
as $$
  select n.*
  from public.table_narrations n
  where public.is_campaign_gm(n.campaign_id)
  order by n.created_at, n.id;
$$;

revoke execute on function public.export_gm_proposals(), public.export_table_narrations()
  from public, anon;
grant execute on function public.export_gm_proposals(), public.export_table_narrations()
  to authenticated;
