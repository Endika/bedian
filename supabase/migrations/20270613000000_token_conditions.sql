-- A token of the board may carry conditions, a level of exhaustion and, if it is the token of a character,
-- the death saving throws of that character. They live on the token and not on the sheet: they outlast a
-- combat and travel with the token from board to board, which keeps its id.
--
-- `conditions` are ids of the rule profile (grappled, prone, ...): the server checks them against the profile,
-- the database only the shape of an id and that there are no more than the 15 of the SRD. `exhaustion` is the
-- level, 0 to 6. `death_successes` and `death_failures` count 0 to 3 and `stable` says the token is stable at
-- 0 hit points; three failures are a death. Only the server reads the columns: players are told what they may
-- read and the grant of `tokens` is by column, so a column added later stays closed to them until it is granted.

create function public.token_conditions_valid(p_conditions text[])
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  condition text;
begin
  if cardinality(p_conditions) > 15 or array_ndims(p_conditions) > 1 then
    return false;
  end if;
  foreach condition in array p_conditions loop
    if condition is null or condition !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(condition) > 40 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

alter table public.tokens
  add column conditions text[] not null default '{}',
  add column exhaustion smallint not null default 0,
  add column death_successes smallint not null default 0,
  add column death_failures smallint not null default 0,
  add column stable boolean not null default false,
  add constraint tokens_conditions_valid check (public.token_conditions_valid(conditions)),
  add constraint tokens_exhaustion_check check (exhaustion between 0 and 6),
  add constraint tokens_death_successes_check check (death_successes between 0 and 3),
  add constraint tokens_death_failures_check check (death_failures between 0 and 3);

-- A board made with tokens, and tokens placed on a board, keep the conditions they come with: a copy
-- is made by the server from the token it copies, so it carries the same ones.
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
    monster_id, hp_current, hp_max, bars, border_color, conditions, exhaustion, death_successes, death_failures, stable
  )
  select r.id, created.id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, r.visible_to_party, r.hidden, r.monster_id, r.hp_current, r.hp_max,
         coalesce(r.bars, '[null,null,null]'::jsonb), r.border_color, coalesce(r.conditions, '{}'),
         coalesce(r.exhaustion, 0), coalesce(r.death_successes, 0), coalesce(r.death_failures, 0),
         coalesce(r.stable, false)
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
    light, visible_to_party, hidden, ambient_script, monster_id, hp_current, hp_max, bars, border_color,
    conditions, exhaustion, death_successes, death_failures, stable
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, coalesce(r.darkvision_feet, 0), r.light, false, r.hidden, r.ambient_script, r.monster_id,
         r.hp_current, r.hp_max, coalesce(r.bars, '[null,null,null]'::jsonb), r.border_color,
         coalesce(r.conditions, '{}'), coalesce(r.exhaustion, 0), coalesce(r.death_successes, 0),
         coalesce(r.death_failures, 0), coalesce(r.stable, false)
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

-- The patch of the game master with the conditions and the exhaustion as well. The earlier overload stays, as
-- the server that is running calls it until the next one is out; a caller of this one tells the whole token, as it
-- already does for the label, the owner and the hit points.
create function public.board_apply_patch(
  p_board_id uuid,
  p_token_id uuid,
  p_side text,
  p_hidden boolean,
  p_label text,
  p_owner_id uuid,
  p_version int,
  p_explored text,
  p_seen uuid[],
  p_hp_current int,
  p_hp_max int,
  p_conditions text[],
  p_exhaustion int
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens
    set side = p_side, hidden = p_hidden, label = p_label, owner_id = p_owner_id,
        ambient_script = case when p_side = 'ambient' then ambient_script end,
        hp_current = p_hp_current, hp_max = p_hp_max,
        conditions = p_conditions, exhaustion = p_exhaustion
    where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)
  from public, anon, authenticated;
grant execute on function public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)
  to service_role;
