create table public.rolls (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references auth.users (id) on delete cascade,
  actor_token_id uuid,
  spec text not null check (char_length(spec) between 1 and 64),
  purpose text not null default '' check (char_length(purpose) <= 80),
  outcome jsonb not null check (jsonb_typeof(outcome) = 'object'),
  total int not null,
  success boolean,
  anim_seed bigint not null check (anim_seed between 0 and 4294967295),
  visibility text not null default 'public' check (visibility in ('public', 'gm')),
  commitment text,
  source text not null default 'server' check (source in ('server', 'ai')),
  request_key uuid not null,
  created_at timestamptz not null default now(),
  unique (campaign_id, request_key)
);

create index rolls_campaign_created_idx on public.rolls (campaign_id, created_at desc);
create index rolls_actor_created_idx on public.rolls (actor_id, created_at desc);

alter table public.rolls enable row level security;

-- Only the Edge Function writes, with the service role, which does not go through these grants.
revoke all on public.rolls from public, anon, authenticated;
grant select on public.rolls to authenticated;

create policy rolls_select_member on public.rolls
  for select to authenticated
  using (campaign_id in (select public.my_campaign_ids()));

create function public.rolls_check_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The date is the server's: back-dating a row cannot dodge the rate limits below.
  new.created_at := now();
  -- Locks are always taken in this order (person, then campaign) so two inserts cannot deadlock.
  perform pg_advisory_xact_lock(hashtextextended('rolls:actor:' || new.actor_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('rolls:campaign:' || new.campaign_id::text, 0));
  if not exists (
    select 1 from public.campaign_members
    where campaign_id = new.campaign_id and user_id = new.actor_id
  ) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if (
    select count(*) from public.rolls
    where actor_id = new.actor_id and created_at > now() - interval '1 minute'
  ) >= 60 then
    raise exception 'too many rolls per minute' using errcode = '53400';
  end if;
  if (
    select count(*) from public.rolls
    where actor_id = new.actor_id and created_at > now() - interval '1 day'
  ) >= 2000 then
    raise exception 'too many rolls per day' using errcode = '53400';
  end if;
  if (select count(*) from public.rolls where campaign_id = new.campaign_id) >= 50000 then
    raise exception 'roll limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke execute on function public.rolls_check_insert() from public, anon, authenticated;

create trigger rolls_check_insert
  before insert on public.rolls
  for each row execute function public.rolls_check_insert();

create function public.rolls_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A roll never changes, for any role. A later task that must reveal a hidden roll adds its own whitelist here.
  raise exception 'a roll cannot be rewritten' using errcode = '42501';
end;
$$;

revoke execute on function public.rolls_immutable() from public, anon, authenticated;

create trigger rolls_immutable
  before update on public.rolls
  for each row execute function public.rolls_immutable();

create function public.export_rolls()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.id), '[]'::jsonb)
  from public.rolls r
  where r.actor_id = (select auth.uid());
$$;

revoke execute on function public.export_rolls() from public, anon;
grant execute on function public.export_rolls() to authenticated;
