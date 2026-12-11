create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80 and title = btrim(title)),
  profile_id text not null check (profile_id ~ '^[a-z0-9][a-z0-9.-]{0,63}$'),
  kind text not null check (kind in ('sandbox', 'campaign')),
  created_at timestamptz not null default now()
);

create index campaigns_owner_id_idx on public.campaigns (owner_id);
create unique index campaigns_one_sandbox_per_owner on public.campaigns (owner_id) where kind = 'sandbox';

create table public.campaign_members (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('gm', 'player')),
  primary key (campaign_id, user_id)
);

create index campaign_members_user_id_idx on public.campaign_members (user_id);

create function public.is_campaign_member(c uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = c and user_id = (select auth.uid())
  );
$$;

create function public.is_campaign_gm(c uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = c and user_id = (select auth.uid()) and role = 'gm'
  );
$$;

create function public.my_campaign_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select campaign_id from public.campaign_members where user_id = (select auth.uid());
$$;

revoke execute on function
  public.is_campaign_member(uuid), public.is_campaign_gm(uuid), public.my_campaign_ids()
  from public, anon;
grant execute on function
  public.is_campaign_member(uuid), public.is_campaign_gm(uuid), public.my_campaign_ids()
  to authenticated;

alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;

revoke all on public.campaigns, public.campaign_members from public, anon, authenticated;
grant select on public.campaigns, public.campaign_members to authenticated;
grant insert (id, title, profile_id, kind) on public.campaigns to authenticated;
grant update (title) on public.campaigns to authenticated;

create policy campaigns_select_member on public.campaigns
  for select to authenticated
  using (owner_id = (select auth.uid()) or id in (select public.my_campaign_ids()));

create policy campaigns_insert_own on public.campaigns
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and kind = 'campaign');

create policy campaigns_update_owner on public.campaigns
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy campaign_members_select_member on public.campaign_members
  for select to authenticated
  using (campaign_id in (select public.my_campaign_ids()));

create function public.campaigns_add_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.campaign_members (campaign_id, user_id, role)
  values (new.id, new.owner_id, 'gm');
  return new;
end;
$$;

revoke execute on function public.campaigns_add_owner() from public, anon, authenticated;

create trigger campaigns_add_owner_as_gm
  after insert on public.campaigns
  for each row execute function public.campaigns_add_owner();

create function public.campaigns_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('campaigns:' || new.owner_id::text, 0));
  if (select count(*) from public.campaigns where owner_id = new.owner_id) >= 20 then
    raise exception 'campaign limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

create trigger campaigns_limit_per_owner
  before insert on public.campaigns
  for each row execute function public.campaigns_limit();

create function public.ensure_sandbox(p_profile_id text)
returns public.campaigns
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  found_row public.campaigns;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('sandbox:' || uid::text, 0));
  select * into found_row from public.campaigns where owner_id = uid and kind = 'sandbox';
  if found then
    return found_row;
  end if;
  insert into public.campaigns (owner_id, title, profile_id, kind)
  values (uid, 'Mesa de pruebas', p_profile_id, 'sandbox')
  returning * into found_row;
  return found_row;
end;
$$;

revoke execute on function public.ensure_sandbox(text) from public, anon;
grant execute on function public.ensure_sandbox(text) to authenticated;

create function public.export_campaigns()
returns table (
  id uuid,
  title text,
  profile_id text,
  kind text,
  created_at timestamptz,
  role text,
  member_count int,
  owned_by_you boolean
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
    c.owner_id = (select auth.uid())
  from public.campaign_members me
  join public.campaigns c on c.id = me.campaign_id
  where me.user_id = (select auth.uid())
  order by c.created_at, c.id;
$$;

revoke execute on function public.export_campaigns() from public, anon;
grant execute on function public.export_campaigns() to authenticated;
