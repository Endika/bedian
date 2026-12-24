-- What anybody at the table is told of the people of a place who stand on a board: their face, what they say to the air
-- and what they say to each other. The profile is for the game master, who reads the table itself; a player is told only
-- of the people they see, and of a talk only when they see everybody in it.
create function public.board_town(p_board uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  of_campaign uuid;
  shown text[];
begin
  select b.campaign_id into of_campaign from public.boards b
  where b.id = p_board and public.is_campaign_member(b.campaign_id);
  if of_campaign is null then
    raise exception 'only who sits at the table hears its people' using errcode = '42501';
  end if;
  select coalesce(array_agg(t.ambient_script), '{}') into shown from public.tokens t
  where t.board_id = p_board and t.ambient_script like 'vecino-%' and not t.hidden
    and (t.visible_to_party or public.is_campaign_gm(of_campaign));
  return (
    with towns as (
      select p.place_id, p.data from public.place_townsfolk p where p.campaign_id = of_campaign
    )
    select jsonb_build_object(
      'people', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', who ->> 'id', 'portrait', who -> 'portrait', 'lines', who -> 'lines') order by who ->> 'id'), '[]'::jsonb)
        from towns, jsonb_array_elements(towns.data -> 'people') who
        where who ->> 'id' = any (shown)
      ),
      'talks', (
        select coalesce(jsonb_agg(talk order by towns.place_id, n), '[]'::jsonb)
        from towns, jsonb_array_elements(towns.data -> 'talks') with ordinality as spoken (talk, n)
        where not exists (
          select 1 from jsonb_array_elements(talk) said where (said ->> 'who' = any (shown)) is not true
        )
      )
    )
  );
end;
$$;

revoke execute on function public.board_town(uuid) from public, anon;
grant execute on function public.board_town(uuid) to authenticated;

-- The board made from the map of a place starts with its people on it: what each of them is goes with their token.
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
    monster_id, hp_current, hp_max, bars, border_color, conditions, exhaustion, death_successes, death_failures, stable,
    ambient_script
  )
  select r.id, created.id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, r.visible_to_party, r.hidden, r.monster_id, r.hp_current, r.hp_max,
         coalesce(r.bars, '[null,null,null]'::jsonb), r.border_color, coalesce(r.conditions, '{}'),
         coalesce(r.exhaustion, 0), coalesce(r.death_successes, 0), coalesce(r.death_failures, 0),
         coalesce(r.stable, false), r.ambient_script
    from jsonb_populate_recordset(null::public.tokens, p_tokens) r;
  insert into public.fog (board_id, group_key, explored) values (created.id, 'party', p_explored);
  update public.campaigns set active_board_id = created.id
    where id = p_campaign_id and active_board_id is null;
  return jsonb_build_object('id', created.id, 'version', (select version from public.boards where id = created.id));
end;
$$;
