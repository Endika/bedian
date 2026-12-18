-- A token may carry a border colour of its own, which is drawn in place of the colour of its side, and a
-- character may carry a portrait, which every token of that character wears.
--
-- The colour is `tokens.border_color`, lowercase `#rrggbb` as a colour picker gives it, or null for the
-- colour of the side. The portrait is `characters.portrait_asset_id`, one file of kind `portrait`: the
-- character is the one source, and a token reads it through `character_id`, so no token keeps a copy that
-- could differ. The same slot is where a generated portrait, or the portrait of a creature of a bestiary, will go.
-- Only the server reads the colour and the portrait of a token: the grant of `tokens` is by column, so a column
-- added later stays closed to players until it is granted.

alter table public.tokens
  add column border_color text,
  add constraint tokens_border_color_check check ((border_color ~ '^#[0-9a-f]{6}$') is not false);

alter table public.characters
  add column portrait_asset_id uuid references public.assets (id) on delete set null;

create index characters_portrait_asset_id_idx on public.characters (portrait_asset_id)
  where portrait_asset_id is not null;

-- Changing only the portrait is not a change of the sheet: the sheet that is open must still be saved.
create or replace function public.characters_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.portrait_asset_id is distinct from old.portrait_asset_id
    and new.data = old.data and new.schema_version = old.schema_version
  then
    return new;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

-- Whether the caller runs a table where the character sits. A sheet is its owner's, so the game master
-- reaches it only through the functions that ask this, never through a policy on `characters`.
create function public.runs_character_table(p_character uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.seat_characters sc
      join public.campaign_seats s on s.id = sc.seat_id
     where sc.character_id = p_character and public.is_campaign_gm(s.campaign_id)
  );
$$;

revoke execute on function public.runs_character_table(uuid) from public, anon, authenticated;

-- The portrait of a character, for its owner and the game master of a table where it sits; null for anyone
-- else, which is what a character without one answers too.
create function public.character_portrait(p_character uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.portrait_asset_id
    from public.characters c
   where c.id = p_character
     and (c.owner_id = (select auth.uid()) or public.runs_character_table(c.id));
$$;

revoke execute on function public.character_portrait(uuid) from public, anon;
grant execute on function public.character_portrait(uuid) to authenticated;

-- Gives a character a portrait, or takes it away with null. The owner of the character and the game
-- master of a table where it sits may; the file must be a portrait of the caller that has been confirmed.
create function public.set_character_portrait(p_character uuid, p_asset uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.characters c
     where c.id = p_character
       and (c.owner_id = (select auth.uid()) or public.runs_character_table(c.id))
  ) then
    raise exception 'only the owner of a character or the game master of its table sets its portrait'
      using errcode = '42501';
  end if;
  if p_asset is not null and not exists (
    select 1 from public.assets a
     where a.id = p_asset and a.owner_id = (select auth.uid()) and a.kind = 'portrait' and a.status = 'ready'
  ) then
    raise exception 'a portrait is a file of your own, of kind portrait, already confirmed'
      using errcode = '22023';
  end if;
  update public.characters set portrait_asset_id = p_asset where id = p_character;
end;
$$;

revoke execute on function public.set_character_portrait(uuid, uuid) from public, anon;
grant execute on function public.set_character_portrait(uuid, uuid) to authenticated;

-- The files a person may see now include the portrait of a character: their own, the game master's of a table
-- where it sits, and anyone's who is in a campaign that has a token of that character on a board.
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
    );
$$;

-- A board made with tokens, and tokens placed on a board, keep the border colour they come with.
create or replace function public.board_create(
  p_campaign_id uuid,
  p_name text,
  p_schema_version int,
  p_snapshot jsonb,
  p_secret jsonb,
  p_background_asset_id uuid,
  p_tokens jsonb,
  p_explored text,
  p_source_map_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  created public.boards;
begin
  insert into public.boards (campaign_id, name, map_snapshot, schema_version, background_asset_id, source_map_id)
  values (p_campaign_id, p_name, p_snapshot, p_schema_version, p_background_asset_id, p_source_map_id)
  returning * into created;
  insert into public.board_secrets (board_id, data) values (created.id, p_secret);
  insert into public.tokens (
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, light, visible_to_party, hidden,
    monster_id, hp_current, hp_max, bars, border_color
  )
  select r.id, created.id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, r.visible_to_party, r.hidden, r.monster_id, r.hp_current, r.hp_max,
         coalesce(r.bars, '[null,null,null]'::jsonb), r.border_color
    from jsonb_populate_recordset(null::public.tokens, p_tokens) r;
  insert into public.fog (board_id, group_key, explored) values (created.id, 'party', p_explored);
  update public.campaigns set active_board_id = created.id
    where id = p_campaign_id and active_board_id is null;
  return jsonb_build_object('id', created.id, 'version', (select version from public.boards where id = created.id));
end;
$$;

create or replace function public.board_apply_place_many(
  p_board_id uuid,
  p_version int,
  p_tokens jsonb,
  p_explored text,
  p_seen uuid[]
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  insert into public.tokens (
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, darkvision_feet,
    light, visible_to_party, hidden, ambient_script, monster_id, hp_current, hp_max, bars, border_color
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, coalesce(r.darkvision_feet, 0), r.light, false, r.hidden, r.ambient_script, r.monster_id,
         r.hp_current, r.hp_max, coalesce(r.bars, '[null,null,null]'::jsonb), r.border_color
    from jsonb_array_elements(p_tokens) as e (value),
         lateral jsonb_populate_record(null::public.tokens, e.value) r;
  insert into public.token_secrets (token_id, copy_of)
  select (e.value ->> 'id')::uuid, (e.value ->> 'copy_of')::uuid
    from jsonb_array_elements(p_tokens) as e (value)
   where e.value ->> 'copy_of' is not null;
  if exists (
    select 1
      from public.token_secrets s
      join public.tokens original on original.id = s.copy_of
     where s.token_id in (select (e.value ->> 'id')::uuid from jsonb_array_elements(p_tokens) as e (value))
       and (original.board_id <> p_board_id
            or exists (select 1 from public.token_secrets of_copy where of_copy.token_id = original.id))
  ) then
    raise exception 'a copy is of a token of this board that is not a copy' using errcode = '22023';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  -- Each row moved the version on its own; the board has changed once. Setting a value that is
  -- already there would only make the touch trigger move it again.
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

-- Replaces the border colour of a token, or takes it away with null. Only the server calls this, after it has
-- checked that the person is the game master of the board or the one who carries the token.
create function public.board_apply_border(p_board_id uuid, p_version int, p_token_id uuid, p_color text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens set border_color = p_color where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function public.board_apply_border(uuid, int, uuid, text) from public, anon, authenticated;
grant execute on function public.board_apply_border(uuid, int, uuid, text) to service_role;
