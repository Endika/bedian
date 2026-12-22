-- The picture of its own that a homebrew item may have. A sheet names the file, and names nothing it has no right to:
-- here is which file each character may show, kept in step with what its sheet and what waits for it name.

create table public.homebrew_images (
  asset_id uuid not null references public.assets (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  primary key (asset_id, character_id)
);

create index homebrew_images_character_id_idx on public.homebrew_images (character_id);

-- Nobody reads it but the functions below: the browser asks for the pictures through the function that signs them.
alter table public.homebrew_images enable row level security;
revoke all on public.homebrew_images from public, anon, authenticated;

-- The pictures the items of a list name.
create function public.homebrew_image_ids(p_items jsonb)
returns setof text
language sql
immutable
set search_path = ''
as $$
  select item ->> 'imageAssetId'
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) item
   where item ->> 'imageAssetId' is not null;
$$;

revoke execute on function public.homebrew_image_ids(jsonb) from public, anon, authenticated;

-- A person's own pictures are linked when their sheet names them; one of somebody else stays linked, as it was
-- when the game master gave it, while the sheet or what waits still names it.
create function public.homebrew_images_sync(p_character uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with named as (
    select public.homebrew_image_ids(c.data -> 'homebrew') as id
      from public.characters c where c.id = p_character
    union
    select public.homebrew_image_ids(jsonb_build_array(g.item))
      from public.homebrew_grants g where g.character_id = p_character
  ), dropped as (
    delete from public.homebrew_images i
     where i.character_id = p_character and i.asset_id::text not in (select id from named)
  )
  insert into public.homebrew_images (asset_id, character_id)
  select a.id, c.id
    from public.characters c
    join public.assets a on a.owner_id = c.owner_id and a.kind = 'portrait' and a.status = 'ready'
   where c.id = p_character and a.id::text in (select id from named)
  on conflict do nothing;
$$;

revoke execute on function public.homebrew_images_sync(uuid) from public, anon, authenticated;

create function public.homebrew_images_follow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'characters' then
    perform public.homebrew_images_sync(new.id);
  else
    perform public.homebrew_images_sync(old.character_id);
  end if;
  return null;
end;
$$;

revoke execute on function public.homebrew_images_follow() from public, anon, authenticated;

create trigger characters_homebrew_images_insert
  after insert on public.characters
  for each row when (new.data ? 'homebrew')
  execute function public.homebrew_images_follow();

create trigger characters_homebrew_images_update
  after update of data on public.characters
  for each row when (old.data -> 'homebrew' is distinct from new.data -> 'homebrew')
  execute function public.homebrew_images_follow();

create trigger homebrew_grants_images
  after delete on public.homebrew_grants
  for each row execute function public.homebrew_images_follow();

create or replace function public.homebrew_grant(p_campaign uuid, p_character uuid, p_item jsonb, p_content text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a campaign gives items there' using errcode = '42501';
  end if;
  perform public.homebrew_give(p_campaign, p_character, gen_random_uuid(), p_item, p_content);
  -- The picture goes with the item, only when it is the giver's own.
  insert into public.homebrew_images (asset_id, character_id)
  select a.id, p_character
    from public.assets a
   where a.owner_id = (select auth.uid()) and a.kind = 'portrait' and a.status = 'ready'
     and a.id::text = p_item ->> 'imageAssetId'
  on conflict do nothing;
end;
$$;

-- The picture of an item is seen by the owner of its character and by whoever sits at a table with it.
create or replace function public.assets_visible(p_user uuid, p_ids uuid[])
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
      or exists (
        select 1
        from public.characters c
        where c.portrait_asset_id = a.id
          and (
            c.owner_id = p_user
            or exists (
              select 1
              from public.tokens t
              join public.boards b on b.id = t.board_id
              join public.campaign_members me on me.campaign_id = b.campaign_id and me.user_id = p_user
              where t.character_id = c.id
            )
            or exists (
              select 1
              from public.seat_characters sc
              join public.campaign_seats s on s.id = sc.seat_id
              join public.campaign_members me
                on me.campaign_id = s.campaign_id and me.user_id = p_user and me.role = 'gm'
              where sc.character_id = c.id
            )
          )
      )
      or exists (
        select 1
        from public.homebrew_images i
        join public.characters c on c.id = i.character_id
        where i.asset_id = a.id
          and (
            c.owner_id = p_user
            or exists (
              select 1
              from public.seat_characters sc
              join public.campaign_seats s on s.id = sc.seat_id
              join public.campaign_members me on me.campaign_id = s.campaign_id and me.user_id = p_user
              where sc.character_id = c.id
            )
          )
      )
    );
$$;

-- And it is in use while a character has it.
create or replace function public.assets_unused(p_owner uuid, p_before timestamptz)
returns table (id uuid, key text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.key
  from public.assets a
  where a.owner_id = p_owner
    and a.status = 'ready'
    and a.created_at < p_before
    and not exists (select 1 from public.maps m where m.background_asset_id = a.id)
    and not exists (select 1 from public.boards b where b.background_asset_id = a.id)
    and not exists (select 1 from public.characters c where c.portrait_asset_id = a.id)
    and not exists (select 1 from public.homebrew_images i where i.asset_id = a.id)
  order by a.created_at, a.id;
$$;

create or replace function public.assets_unused_among(p_owner uuid, p_ids uuid[])
returns table (id uuid, key text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.key
  from public.assets a
  where a.owner_id = p_owner
    and a.status = 'ready'
    and a.id = any (p_ids)
    and not exists (select 1 from public.maps m where m.background_asset_id = a.id)
    and not exists (select 1 from public.boards b where b.background_asset_id = a.id)
    and not exists (select 1 from public.characters c where c.portrait_asset_id = a.id)
    and not exists (select 1 from public.homebrew_images i where i.asset_id = a.id)
  order by a.created_at, a.id;
$$;
