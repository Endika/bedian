-- The ordinary people of each place of a campaign: who they are, how they move and what they talk about. The profiles are
-- for the game master alone, so nobody else reads the table; the players hear the talks through a function of its own.

create table public.place_townsfolk (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The place of the dossier, which is JSON and cannot be referenced.
  place_id uuid not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32768),
  primary key (campaign_id, place_id)
);

alter table public.place_townsfolk enable row level security;

revoke all on public.place_townsfolk from public, anon, authenticated;
grant select, insert, update on public.place_townsfolk to authenticated;

create policy place_townsfolk_gm on public.place_townsfolk
  for all to authenticated
  using (public.is_campaign_gm(campaign_id))
  with check (public.is_campaign_gm(campaign_id));

-- As many places as a dossier may hold (DOSSIER_SECTIONS), and room for the ones that were taken out of it.
create function public.place_townsfolk_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.place_townsfolk p where p.campaign_id = new.campaign_id) >= 80 then
    raise exception 'too many places with people' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.place_townsfolk_limit() from public, anon, authenticated;

create trigger place_townsfolk_limit before insert on public.place_townsfolk
  for each row execute function public.place_townsfolk_limit();

comment on column public.place_townsfolk.data is
  'Free text written by the gm or by the AI for them. Exported with the account and deleted with the campaign.';
