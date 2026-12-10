create table public.characters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id text not null check (profile_id ~ '^[a-z0-9][a-z0-9.-]{0,63}$'),
  schema_version int not null check (schema_version >= 1),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 262144),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp()
);

create index characters_owner_id_idx on public.characters (owner_id);

alter table public.characters enable row level security;

revoke all on public.characters from public, anon, authenticated;
grant select, delete on public.characters to authenticated;
grant insert (id, profile_id, schema_version, data) on public.characters to authenticated;
grant update (schema_version, data) on public.characters to authenticated;

create policy characters_select_own on public.characters
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy characters_insert_own on public.characters
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy characters_update_own on public.characters
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy characters_delete_own on public.characters
  for delete to authenticated
  using (owner_id = (select auth.uid()));

create function public.characters_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger characters_touch_updated_at
  before update on public.characters
  for each row execute function public.characters_touch();

create function public.characters_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('characters:' || new.owner_id::text, 0));
  if (select count(*) from public.characters where owner_id = new.owner_id) >= 200 then
    raise exception 'character limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

create trigger characters_limit_per_owner
  before insert on public.characters
  for each row execute function public.characters_limit();
