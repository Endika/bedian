create table public.maps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80 and name !~ '[[:cntrl:]]' and btrim(name) <> ''),
  schema_version int not null check (schema_version >= 1),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 65536),
  background_asset_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp()
);

create index maps_owner_id_idx on public.maps (owner_id);

alter table public.maps enable row level security;

revoke all on public.maps from public, anon, authenticated;
grant select, delete on public.maps to authenticated;
grant insert (id, name, schema_version, data, background_asset_id) on public.maps to authenticated;
grant update (name, schema_version, data, background_asset_id) on public.maps to authenticated;

create policy maps_select_own on public.maps
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy maps_insert_own on public.maps
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy maps_update_own on public.maps
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy maps_delete_own on public.maps
  for delete to authenticated
  using (owner_id = (select auth.uid()));

create function public.maps_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger maps_touch_updated_at
  before update on public.maps
  for each row execute function public.maps_touch();

create function public.maps_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.maps where id = new.id) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('maps:' || new.owner_id::text, 0));
  if (select count(*) from public.maps where owner_id = new.owner_id) >= 100 then
    raise exception 'map limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

create trigger maps_limit_per_owner
  before insert on public.maps
  for each row execute function public.maps_limit();
