-- What a spell will still do to a creature as its turns begin or end, with nobody keeping it up: an acid that goes on
-- burning. The server names it, which knows the rules, and `combat_apply` leaves the list it is given in place of the one
-- before. It goes with the combat. The function is the version of 20270828000000 with that change.

alter table public.combatants
  add column aftermath jsonb not null default '[]'
    check (jsonb_typeof(aftermath) = 'array' and pg_column_size(aftermath) <= 4096);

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
      - 'bonus_used' - 'disengaged' - 'dodging' - 'reaction_used' - 'surged' - 'marks' - 'aftermath' <> '{}'::jsonb
      or jsonb_typeof(coalesce(e -> 'marks', '[]'::jsonb)) <> 'array'
      or exists (
        select 1 from jsonb_array_elements(coalesce(e -> 'marks', '[]'::jsonb)) m
        where not public.game_event_slug_ok(m)
      )
    then
      raise exception 'what is spent is {token_id, moved_feet, dashes, ...}' using errcode = '22023';
    end if;
    update public.combatants k set
      moved_feet = k.moved_feet + coalesce((e ->> 'moved_feet')::int, 0),
      dashes = k.dashes + coalesce((e ->> 'dashes')::smallint, 0),
      attacks_made = case when e ? 'surged' then 0
        else k.attacks_made + coalesce((e ->> 'attacks_made')::smallint, 0) end,
      action_used = not e ? 'surged' and (k.action_used or coalesce((e ->> 'action_used')::boolean, false)),
      surged = k.surged or e ? 'surged',
      aftermath = coalesce(e -> 'aftermath', k.aftermath),
      marks = k.marks || array(select jsonb_array_elements_text(coalesce(e -> 'marks', '[]'::jsonb))),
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
