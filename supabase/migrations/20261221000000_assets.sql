create table public.assets (
  id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  key text not null unique,
  kind text not null check (kind in ('image', 'portrait')),
  bytes int not null check (bytes > 0),
  width int not null check (width between 1 and 2560),
  height int not null check (height between 1 and 2560),
  status text not null default 'pending' check (status in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  -- The object always lives under its owner's prefix, named after its own id.
  check (
    key in (
      'u/' || owner_id::text || '/' || id::text || '.webp',
      'u/' || owner_id::text || '/' || id::text || '.jpg'
    )
  ),
  check ((kind = 'image' and bytes <= 600000) or (kind = 'portrait' and bytes <= 60000))
);

create index assets_owner_idx on public.assets (owner_id);
create index assets_pending_idx on public.assets (created_at) where status = 'pending';

alter table public.assets enable row level security;

-- Only the Edge Function writes, with the service role, which does not go through these grants.
-- The key is not granted: the browser never needs it, and the function signs the reads.
revoke all on public.assets from public, anon, authenticated;
grant select (id, owner_id, kind, bytes, width, height, status, created_at) on public.assets to authenticated;

create policy assets_select_own on public.assets
  for select to authenticated
  using (owner_id = (select auth.uid()));

create function public.assets_check_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  new.status := 'pending';
  perform pg_advisory_xact_lock(hashtextextended('assets:' || new.owner_id::text, 0));
  if (select count(*) from public.assets where owner_id = new.owner_id) >= 300 then
    raise exception 'file limit reached' using errcode = '54000';
  end if;
  if (
    select coalesce(sum(bytes), 0) from public.assets where owner_id = new.owner_id
  ) + new.bytes > 100000000 then
    raise exception 'storage limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke execute on function public.assets_check_insert() from public, anon, authenticated;

create trigger assets_check_insert
  before insert on public.assets
  for each row execute function public.assets_check_insert();

create function public.assets_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The only change a row ever has is the step from pending to ready.
  if old.status = 'pending' and new.status = 'ready'
    and new.id = old.id and new.owner_id = old.owner_id and new.key = old.key
    and new.kind = old.kind and new.bytes = old.bytes and new.width = old.width
    and new.height = old.height and new.created_at = old.created_at then
    return new;
  end if;
  raise exception 'an asset cannot be rewritten' using errcode = '42501';
end;
$$;

revoke execute on function public.assets_guard_update() from public, anon, authenticated;

create trigger assets_guard_update
  before update on public.assets
  for each row execute function public.assets_guard_update();

-- The files of the given ids that a person may see, for the function that signs reads: their own, and
-- the background of a board of a campaign they are in, but only when whoever uploaded it is a game
-- master of that campaign (so naming someone else's file as a background shows nothing).
create function public.assets_visible(p_user uuid, p_ids uuid[])
returns table (id uuid, key text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.key
  from public.assets a
  where a.id = any (p_ids)
    and a.status = 'ready'
    and (
      a.owner_id = p_user
      or exists (
        select 1
        from public.boards b
        join public.campaign_members me on me.campaign_id = b.campaign_id and me.user_id = p_user
        join public.campaign_members gm
          on gm.campaign_id = b.campaign_id and gm.user_id = a.owner_id and gm.role = 'gm'
        where b.background_asset_id = a.id
      )
    );
$$;

revoke execute on function public.assets_visible(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.assets_visible(uuid, uuid[]) to service_role;

create function public.export_assets()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id, 'kind', a.kind, 'bytes', a.bytes, 'width', a.width,
        'height', a.height, 'status', a.status, 'created_at', a.created_at
      )
      order by a.created_at, a.id
    ),
    '[]'::jsonb
  )
  from public.assets a
  where a.owner_id = (select auth.uid());
$$;

revoke execute on function public.export_assets() from public, anon;
grant execute on function public.export_assets() to authenticated;
