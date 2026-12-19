-- Things happen to creatures outside a combat too (a trap, a fall, a spell cast at a table that is not fighting), and
-- the AI that runs the table writes them as it writes them in one: hit points, conditions and the like of the tokens,
-- the sheets of the characters among them and the lines of the record, all or nothing. `combat_apply` is the only
-- function that could, and it needs a combat; this is the same without one, and refuses while there is one (what
-- happens to a creature then is part of the turn, and goes through `combat_apply`).
--
-- The writing of tokens and sheets that `combat_apply` did in its own body moves to two helpers that both functions
-- run; `combat_apply` is otherwise the function of 20270618000000_combat_spent_version.sql as it was.
--
-- `combat_join` also changes: when the creatures that hold the turn are still in the order the turn stays where it
-- is, whatever number its slot now has. Before, a creature that joined ahead of them renumbered their slot and the
-- turn was entered again: a step of the AI in that turn lost its lease, a foe that had finished its turn played again.

create function public.combat_write_tokens(p_board uuid, p_tokens jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
begin
  for e in select x from jsonb_array_elements(p_tokens) x loop
    if jsonb_typeof(e) <> 'object' or e - 'id' - 'hp_current' - 'conditions' - 'exhaustion'
      - 'death_successes' - 'death_failures' - 'stable' <> '{}'::jsonb
    then
      raise exception 'a token change is {id, hp_current, conditions, ...}' using errcode = '22023';
    end if;
    update public.tokens t set
      hp_current = case when e ? 'hp_current' then (e ->> 'hp_current')::int else t.hp_current end,
      conditions = case when e ? 'conditions'
        then array(select jsonb_array_elements_text(e -> 'conditions')) else t.conditions end,
      exhaustion = case when e ? 'exhaustion' then (e ->> 'exhaustion')::smallint else t.exhaustion end,
      death_successes = case when e ? 'death_successes'
        then (e ->> 'death_successes')::smallint else t.death_successes end,
      death_failures = case when e ? 'death_failures'
        then (e ->> 'death_failures')::smallint else t.death_failures end,
      stable = case when e ? 'stable' then (e ->> 'stable')::boolean else t.stable end
    where t.id = (e ->> 'id')::uuid and t.board_id = p_board;
    if not found then
      raise exception 'no such token' using errcode = 'P0002';
    end if;
  end loop;
end;
$$;

create function public.combat_write_sheets(p_board uuid, p_sheets jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
begin
  for e in select x from jsonb_array_elements(p_sheets) x loop
    if jsonb_typeof(e) <> 'object' or e - 'character_id' - 'current' - 'temporary' <> '{}'::jsonb then
      raise exception 'a sheet change is {character_id, current, temporary}' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.tokens t where t.character_id = (e ->> 'character_id')::uuid and t.board_id = p_board
    ) then
      raise exception 'no such character on this board' using errcode = 'P0002';
    end if;
    update public.characters ch set data = jsonb_set(
      jsonb_set(
        ch.data, '{hitPoints,current}',
        case when e ? 'current' then to_jsonb(greatest((e ->> 'current')::int, 0)) else ch.data #> '{hitPoints,current}' end
      ),
      '{hitPoints,temporary}',
      case when e ? 'temporary' then to_jsonb(greatest((e ->> 'temporary')::int, 0))
        else coalesce(ch.data #> '{hitPoints,temporary}', '0'::jsonb) end
    )
    where ch.id = (e ->> 'character_id')::uuid and ch.data #> '{hitPoints,current}' is not null;
  end loop;
end;
$$;

revoke execute on function
  public.combat_write_tokens(uuid, jsonb),
  public.combat_write_sheets(uuid, jsonb)
  from public, anon, authenticated, service_role;

create or replace function public.combat_apply(
  p_combat uuid,
  p_round int,
  p_position int,
  p_request_key uuid,
  p_board uuid,
  p_board_version int,
  p_tokens jsonb,
  p_sheets jsonb,
  p_spent jsonb,
  p_events jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
  tokens_ jsonb := coalesce(p_tokens, '[]'::jsonb);
  sheets jsonb := coalesce(p_sheets, '[]'::jsonb);
  spent jsonb := coalesce(p_spent, '[]'::jsonb);
  e jsonb;
  board_version int;
begin
  if p_request_key is null or jsonb_typeof(coalesce(p_events, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_events, '[]'::jsonb)) = 0
    or jsonb_typeof(tokens_) <> 'array' or jsonb_typeof(sheets) <> 'array' or jsonb_typeof(spent) <> 'array'
  then
    raise exception 'an action has a key, lists and at least one line' using errcode = '22023';
  end if;
  if c.id is null then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = c.campaign_id and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  if c.round <> p_round or c.turn_position <> p_position then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if p_board is distinct from c.board_id then
    raise exception 'that is not the board of this combat' using errcode = '22023';
  end if;
  select b.version into board_version from public.boards b where b.id = c.board_id for update;
  if board_version <> p_board_version then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;

  perform public.combat_write_tokens(c.board_id, tokens_);
  perform public.combat_write_sheets(c.board_id, sheets);

  for e in select x from jsonb_array_elements(spent) x loop
    if jsonb_typeof(e) <> 'object' or e - 'token_id' - 'moved_feet' - 'dashes' - 'attacks_made' - 'action_used'
      - 'bonus_used' - 'disengaged' - 'dodging' - 'reaction_used' <> '{}'::jsonb
    then
      raise exception 'what is spent is {token_id, moved_feet, dashes, ...}' using errcode = '22023';
    end if;
    update public.combatants k set
      moved_feet = k.moved_feet + coalesce((e ->> 'moved_feet')::int, 0),
      dashes = k.dashes + coalesce((e ->> 'dashes')::smallint, 0),
      attacks_made = k.attacks_made + coalesce((e ->> 'attacks_made')::smallint, 0),
      action_used = k.action_used or coalesce((e ->> 'action_used')::boolean, false),
      bonus_used = k.bonus_used or coalesce((e ->> 'bonus_used')::boolean, false),
      disengaged = k.disengaged or coalesce((e ->> 'disengaged')::boolean, false),
      dodging = k.dodging or coalesce((e ->> 'dodging')::boolean, false),
      reaction_used = k.reaction_used or coalesce((e ->> 'reaction_used')::boolean, false)
    where k.combat_id = c.id and k.token_id = (e ->> 'token_id')::uuid;
    if not found then
      raise exception 'no such combatant' using errcode = 'P0002';
    end if;
  end loop;

  if jsonb_array_length(tokens_) > 0 or jsonb_array_length(spent) > 0 then
    -- Each row touched the version of the board once; the board has changed once. What is spent moves it as
    -- well: two requests that change no token must not both find the same turn to spend.
    update public.boards set version = p_board_version + 1 where id = c.board_id and version <> p_board_version + 1;
    board_version := p_board_version + 1;
  end if;
  perform public.combat_append_events(c.campaign_id, p_events, p_request_key);
  update public.combats set version = version + 1 where id = c.id;
  return jsonb_build_object('applied', true, 'board_version', board_version);
end;
$$;

-- Whoever holds the turn keeps it while they are in the order; see the top of this file.
create or replace function public.combat_join(p_combat uuid, p_round int, p_position int, p_combatants jsonb, p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
  holders uuid[];
  new_position int;
  kept boolean;
begin
  if c.id is null or c.round <> p_round or c.turn_position <> p_position then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  select coalesce(array_agg(k.token_id), '{}') into holders
  from public.combatants k where k.combat_id = c.id and k.position = c.turn_position;
  perform public.combat_set_combatants(c.id, p_combatants);
  select coalesce(
    (select min(k.position) from public.combatants k where k.combat_id = c.id and k.token_id = any(holders)),
    (select min(k.position) from public.combatants k where k.combat_id = c.id and k.position >= c.turn_position),
    (select min(k.position) from public.combatants k where k.combat_id = c.id)
  ) into new_position;
  update public.combats set turn_position = new_position, version = version + 1 where id = c.id;
  perform public.combat_append_events(c.campaign_id, p_events, null);
  select exists (
    select 1 from public.combatants k where k.combat_id = c.id and k.token_id = any(holders)
  ) into kept;
  if not kept then
    update public.combats set turn_done = false where id = c.id;
    perform public.combat_enter_turn(c.id);
  end if;
  return jsonb_build_object('applied', true, 'round', c.round, 'position', new_position);
end;
$$;

-- What happens to creatures when no combat is on: {tokens, sheets} as in `combat_apply`, and the lines of the record
-- (`combat_effect` or `combat_roll`, as in a combat), the first of which carries the key: asking again with it changes
-- nothing and says 'replayed'. Nothing is applied either if a combat is on ('combat_running') or the board is not at
-- the version the caller saw ('stale'). The board moves by one when a token changes. Says {applied, reason, board_version}.
create function public.board_apply_effects(
  p_campaign uuid,
  p_board uuid,
  p_board_version int,
  p_request_key uuid,
  p_tokens jsonb,
  p_sheets jsonb,
  p_events jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  tokens_ jsonb := coalesce(p_tokens, '[]'::jsonb);
  sheets jsonb := coalesce(p_sheets, '[]'::jsonb);
  board_version int;
begin
  if p_request_key is null or jsonb_typeof(coalesce(p_events, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_events, '[]'::jsonb)) = 0
    or jsonb_typeof(tokens_) <> 'array' or jsonb_typeof(sheets) <> 'array'
  then
    raise exception 'an effect has a key, lists and at least one line' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    return jsonb_build_object('applied', false, 'reason', 'combat_running');
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  select b.version into board_version from public.boards b
  where b.id = p_board and b.campaign_id = p_campaign for update;
  if board_version is null then
    raise exception 'that is not a board of this campaign' using errcode = '22023';
  end if;
  if board_version <> p_board_version then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;
  perform public.combat_write_tokens(p_board, tokens_);
  perform public.combat_write_sheets(p_board, sheets);
  if jsonb_array_length(tokens_) > 0 then
    update public.boards set version = p_board_version + 1 where id = p_board and version <> p_board_version + 1;
    board_version := p_board_version + 1;
  end if;
  perform public.combat_append_events(p_campaign, p_events, p_request_key);
  return jsonb_build_object('applied', true, 'board_version', board_version);
end;
$$;

revoke execute on function public.board_apply_effects(uuid, uuid, int, uuid, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.board_apply_effects(uuid, uuid, int, uuid, jsonb, jsonb, jsonb) to service_role;
