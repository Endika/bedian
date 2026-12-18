-- A token of the board may carry up to three bars of its own, besides its hit points: the first, second and
-- third bar of the token, which each table colours as it likes (campaigns.bar_colors) and each person uses for
-- what they like. A bar is {name, current, max, extra, shown}: what is left from 0 to `max`, and `extra` on top
-- of that, which is what a potion may give beyond the most (15/10 (+5)) and which damage spends first.
-- `shown` says whether the table is told of the bar; the owner of the token and the game master always are.
-- The array holds the three places of the bars, a null for a place that has none.
-- Only the server reads the column: players are told the bars they may read and the grant of `tokens` is by
-- column, so a column added later stays closed to them until it is granted.

create function public.token_bars_valid(p_bars jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  bar jsonb;
begin
  if jsonb_typeof(p_bars) is distinct from 'array' or jsonb_array_length(p_bars) <> 3 then
    return false;
  end if;
  for bar in select value from jsonb_array_elements(p_bars) loop
    continue when jsonb_typeof(bar) = 'null';
    if jsonb_typeof(bar) <> 'object'
      or (select count(*) from jsonb_object_keys(bar)) <> 5
      or jsonb_typeof(bar -> 'name') is distinct from 'string'
      or jsonb_typeof(bar -> 'shown') is distinct from 'boolean'
      or jsonb_typeof(bar -> 'current') is distinct from 'number'
      or jsonb_typeof(bar -> 'max') is distinct from 'number'
      or jsonb_typeof(bar -> 'extra') is distinct from 'number'
      or char_length(bar ->> 'name') not between 1 and 20
      or (bar ->> 'name') <> btrim(bar ->> 'name')
      or (bar ->> 'current') !~ '^[0-9]{1,4}$'
      or (bar ->> 'max') !~ '^[0-9]{1,4}$'
      or (bar ->> 'extra') !~ '^[0-9]{1,4}$'
    then
      return false;
    end if;
    if (bar ->> 'max')::int < 1 or (bar ->> 'current')::int > (bar ->> 'max')::int then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

alter table public.tokens
  add column bars jsonb not null default '[null,null,null]'::jsonb,
  add constraint tokens_bars_valid check (public.token_bars_valid(bars));

-- The colours of the three bars of a table, which only its game master changes, through
-- set_campaign_settings, like the rest of the settings. Lowercase hex, as a colour picker gives it.
alter table public.campaigns
  add column bar_colors text[] not null default array['#c93c3c', '#3f9d57', '#3b78d4'],
  add constraint campaigns_bar_colors_check check (
    cardinality(bar_colors) = 3
    and array_ndims(bar_colors) = 1
    and (bar_colors[1] ~ '^#[0-9a-f]{6}$') is true
    and (bar_colors[2] ~ '^#[0-9a-f]{6}$') is true
    and (bar_colors[3] ~ '^#[0-9a-f]{6}$') is true
  );

-- The signature grows, which create or replace cannot do. A call that leaves the colours out keeps the
-- stored ones, so a client from before this migration goes on working while the two deploy apart.
drop function public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text);

-- Returns the stored settings as one jsonb object:
-- {"play_mode": text, "gm_mode": text, "lines": text[], "veils": text[], "romance": boolean,
--  "distance_unit": text, "reply_length": text, "bar_colors": text[]}.
create function public.set_campaign_settings(
  p_campaign uuid,
  p_play_mode text,
  p_gm_mode text,
  p_lines text[],
  p_veils text[],
  p_romance boolean,
  p_distance_unit text default null,
  p_reply_length text default null,
  p_bar_colors text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored jsonb;
begin
  if p_play_mode is null or p_gm_mode is null or p_lines is null or p_veils is null
    or p_romance is null or not public.is_campaign_gm(p_campaign)
  then
    raise exception 'only the gm of a table changes its settings' using errcode = '42501';
  end if;
  update public.campaigns set
    play_mode = p_play_mode,
    gm_mode = p_gm_mode,
    lines = public.clean_table_list(p_lines),
    veils = public.clean_table_list(p_veils),
    romance = p_romance,
    distance_unit = coalesce(p_distance_unit, distance_unit),
    reply_length = coalesce(p_reply_length, reply_length),
    bar_colors = coalesce(p_bar_colors, bar_colors)
  where id = p_campaign
  returning jsonb_build_object(
    'play_mode', play_mode, 'gm_mode', gm_mode, 'lines', lines, 'veils', veils, 'romance', romance,
    'distance_unit', distance_unit, 'reply_length', reply_length, 'bar_colors', bar_colors
  ) into stored;
  return stored;
end;
$$;

revoke execute on function public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])
  from public, anon;
grant execute on function public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])
  to authenticated;

-- The return type grows, which create or replace cannot do.
drop function public.export_campaigns();

create function public.export_campaigns()
returns table (
  id uuid,
  title text,
  profile_id text,
  kind text,
  created_at timestamptz,
  role text,
  member_count int,
  owned_by_you boolean,
  play_mode text,
  gm_mode text,
  lines text[],
  veils text[],
  romance boolean,
  distance_unit text,
  reply_length text,
  bar_colors text[]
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
    c.owner_id = (select auth.uid()),
    c.play_mode,
    c.gm_mode,
    c.lines,
    c.veils,
    c.romance,
    c.distance_unit,
    c.reply_length,
    c.bar_colors
  from public.campaign_members me
  join public.campaigns c on c.id = me.campaign_id
  where me.user_id = (select auth.uid())
  order by c.created_at, c.id;
$$;

revoke execute on function public.export_campaigns() from public, anon;
grant execute on function public.export_campaigns() to authenticated;

-- A board made with tokens, and tokens placed on a board, keep the bars they come with; a caller that
-- says nothing of them places a token with none.
drop function public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid);

create function public.board_create(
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
    monster_id, hp_current, hp_max, bars
  )
  select r.id, created.id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, r.visible_to_party, r.hidden, r.monster_id, r.hp_current, r.hp_max,
         coalesce(r.bars, '[null,null,null]'::jsonb)
    from jsonb_populate_recordset(null::public.tokens, p_tokens) r;
  insert into public.fog (board_id, group_key, explored) values (created.id, 'party', p_explored);
  update public.campaigns set active_board_id = created.id
    where id = p_campaign_id and active_board_id is null;
  return jsonb_build_object('id', created.id, 'version', (select version from public.boards where id = created.id));
end;
$$;

revoke execute on function public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)
  from public, anon, authenticated;
grant execute on function public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid) to service_role;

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
    light, visible_to_party, hidden, ambient_script, monster_id, hp_current, hp_max, bars
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, coalesce(r.darkvision_feet, 0), r.light, false, r.hidden, r.ambient_script, r.monster_id,
         r.hp_current, r.hp_max, coalesce(r.bars, '[null,null,null]'::jsonb)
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

-- Replaces the bars of a token. Only the server calls this, after it has checked that the person is the
-- game master of the board or the one who carries the token.
create function public.board_apply_bars(p_board_id uuid, p_version int, p_token_id uuid, p_bars jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens set bars = p_bars where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function public.board_apply_bars(uuid, int, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.board_apply_bars(uuid, int, uuid, jsonb) to service_role;
