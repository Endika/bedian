-- A token of the board may carry hit points: what is left and the most it can have. A token of the party
-- made from a character will read the sheet instead; every other one keeps its own. Both are null for a
-- token with none to count. Only the server reads them: players are told the numbers of the party and
-- only a state of anyone else, so the columns stay out of what a player may select (the grant of
-- `tokens` is by column, and a column added later stays closed to them until it is granted).
alter table public.tokens
  add column hp_current int,
  add column hp_max int,
  add constraint tokens_hp_max_range check (hp_max between 1 and 9999),
  add constraint tokens_hp_current_range check (hp_current between -9999 and hp_max),
  add constraint tokens_hp_together check ((hp_current is null) = (hp_max is null));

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
    monster_id, hp_current, hp_max
  )
  select r.id, created.id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, r.visible_to_party, r.hidden, r.monster_id, r.hp_current, r.hp_max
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
    light, visible_to_party, hidden, ambient_script, monster_id, hp_current, hp_max
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, coalesce(r.darkvision_feet, 0), r.light, false, r.hidden, r.ambient_script, r.monster_id,
         r.hp_current, r.hp_max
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

-- The hit points go with the rest of what the game master patches; a caller that leaves them out takes
-- them away, so the function is told the whole token, as it already is for the label and the owner.
drop function public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[]);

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
  p_hp_current int default null,
  p_hp_max int default null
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
        hp_current = p_hp_current, hp_max = p_hp_max
    where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int)
  from public, anon, authenticated;
grant execute on function public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int)
  to service_role;
