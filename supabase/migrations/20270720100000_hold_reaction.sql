-- Opportunity attacks (F4). A creature that leaves the reach of a hostile one in its own turn provokes an attack of
-- that one's reaction, and the server resolves it inside the move. Two things are kept for it, on the order:
-- `hold_reaction` (the switch of whoever plays a creature that wants its reaction for something else, which it can
-- change at any time) and `fell_round` (the round in which the creature fell in its own turn: its first death save is
-- at the start of its next turn, and the end of this one does not roll it).
--
-- The move and everything it provokes are written in one function, `board_move_attacked`, which runs the two that
-- exist: `board_apply_move` for the walk and its feet, and `combat_apply` for the damage, the reaction spent and the
-- lines. It takes the locks in their order (the record and the turn of the campaign, the combat, the board) by taking
-- the combat first, as both of them do.
--
-- What the walk noticed travels with it (F5): `p_marks` are kept by `board_keep_marks` and, with `p_snapshot`, `p_secret`
-- and `p_schema_version` (all three or none), the map that holds the doors it found is written by `board_apply_door`,
-- both after the move and the attacks and in the same transaction. A caller that sends none of them writes as before.

alter table public.combatants
  add column hold_reaction boolean not null default false,
  add column fell_round int check (fell_round is null or fell_round >= 1);

-- The switch of a creature. Says whether the creature is in the combat. A change moves the version of the combat,
-- which is what tells the table.
create function public.combat_hold_reaction(p_combat uuid, p_token_id uuid, p_hold boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
begin
  if c.id is null or p_hold is null then
    return false;
  end if;
  update public.combatants set hold_reaction = p_hold where combat_id = c.id and token_id = p_token_id;
  if not found then
    return false;
  end if;
  update public.combats set version = version + 1 where id = c.id;
  return true;
end;
$$;

-- A move in the turn of a combat together with what it provokes: `p_tokens`, `p_sheets`, `p_spent` and `p_events` are
-- those of `combat_apply`, whose first line carries the key `p_request_key`, and `p_fell` says that the creature that
-- walked fell on the way. Refuses, and writes nothing, if the board is not at the version the caller saw ('the board
-- has changed', 40001), the turn has moved ('the turn has moved', 55000) or the key was used already. Says the version
-- of the board.
create function public.board_move_attacked(
  p_board_id uuid,
  p_token_id uuid,
  p_x int,
  p_y int,
  p_version int,
  p_explored text,
  p_seen uuid[],
  p_combat uuid,
  p_round int,
  p_position int,
  p_feet int,
  p_request_key uuid,
  p_tokens jsonb,
  p_sheets jsonb,
  p_spent jsonb,
  p_events jsonb,
  p_fell boolean,
  p_marks jsonb default '[]',
  p_snapshot jsonb default null,
  p_secret jsonb default null,
  p_schema_version int default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
  moved int;
  applied jsonb;
begin
  if c.id is null then
    raise exception 'the turn has moved' using errcode = '55000';
  end if;
  if (p_snapshot is null) <> (p_secret is null) or (p_snapshot is null) <> (p_schema_version is null) then
    raise exception 'a map to write needs its snapshot, its secret and its schema version' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = c.campaign_id and g.request_key = p_request_key
  ) then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  moved := public.board_apply_move(
    p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen, p_combat, p_round, p_position, p_feet
  );
  applied := public.combat_apply(
    p_combat, p_round, p_position, p_request_key, p_board_id, moved, p_tokens, p_sheets, p_spent, p_events
  );
  if not (applied ->> 'applied')::boolean then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  if p_fell then
    update public.combatants set fell_round = c.round where combat_id = c.id and token_id = p_token_id;
  end if;
  perform public.board_keep_marks(p_board_id, p_token_id, p_marks);
  if p_snapshot is not null then
    perform public.board_apply_door(
      p_board_id, (select b.version from public.boards b where b.id = p_board_id), p_schema_version,
      p_snapshot, p_secret, p_explored, p_seen
    );
  end if;
  return (select b.version from public.boards b where b.id = p_board_id);
end;
$$;

revoke execute on function
  public.combat_hold_reaction(uuid, uuid, boolean),
  public.board_move_attacked(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int, uuid, jsonb, jsonb, jsonb, jsonb, boolean, jsonb, jsonb, jsonb, int)
  from public, anon, authenticated;
grant execute on function
  public.combat_hold_reaction(uuid, uuid, boolean),
  public.board_move_attacked(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int, uuid, jsonb, jsonb, jsonb, jsonb, boolean, jsonb, jsonb, jsonb, int)
  to service_role;
