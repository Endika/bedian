-- Traps go off when somebody walks into them (F5). A trap is a zone with a `trap` field in the map, which only the game
-- master reads; what happened to it lives here, in a table no role of the web can read or write, is not published to
-- Realtime and goes with its board. A zone without a row is armed.
--
-- A trap goes off in the same transaction as the move that walked into it: the move, the state of the trap and the line
-- of the record are written all together or not at all. The effect (the saving throw and the damage) is a second step
-- that the server makes afterwards under `pending_key`, which is the key of its lines: if the server falls between the
-- two, the row says what is left to do and the next move, or the game master, finishes it; asking again with the same
-- key writes nothing twice. No die is rolled before the move is written.
--
-- A zone of the kind `trigger` warns the game master the first time somebody of the party steps on it. The mark of that
-- step has no score and no difficulty, so the marks may now lack both, and `how` may be `step`.

create table public.board_secret_states (
  board_id uuid not null references public.boards (id) on delete cascade,
  zone_id text not null check (char_length(zone_id) between 1 and 64),
  armed boolean not null default true,
  times_sprung int not null default 0 check (times_sprung >= 0),
  pending_token_id uuid references public.tokens (id) on delete set null,
  pending_key uuid,
  primary key (board_id, zone_id)
);

create index board_secret_states_token_idx on public.board_secret_states (pending_token_id);

alter table public.board_secret_states enable row level security;
revoke all on public.board_secret_states from public, anon, authenticated;

alter table public.board_secret_marks
  alter column score drop not null,
  alter column dc drop not null,
  drop constraint board_secret_marks_how_check,
  add constraint board_secret_marks_how_check check (how in ('passive', 'search', 'gm', 'step')),
  add constraint board_secret_marks_step_check check ((how = 'step') = (score is null and dc is null));

-- The first step of a token on each of the zones, which the marks keep without a score: a zone that already has one
-- (of this token) is left as it is.
create function public.board_keep_steps(p_board_id uuid, p_token_id uuid, p_zones text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if cardinality(p_zones) > 800 then
    raise exception 'the steps are a list of at most 800' using errcode = '22023';
  end if;
  insert into public.board_secret_marks (board_id, zone_id, token_id, score, dc, how)
  select p_board_id, z, p_token_id, null, null, 'step' from unnest(p_zones) as z
  on conflict (board_id, zone_id, token_id) do nothing;
end;
$$;

-- The trap that went off with a move: `{zone_id, count, rearms, effect_key, line_key, events}`. `count` is the number
-- of times the zone has gone off, this one included, as the caller read it: the trap goes off only if it is armed, has
-- gone off one time less and has nothing left to finish, and otherwise the board has changed ('the board has changed',
-- 40001) and the move is made again from what it is. `effect_key` is null when the trap has no effect to work out.
-- `events` are the lines of the record, narrations for everybody, the first of which carries `line_key`.
create function public.board_spring_trap(p_board_id uuid, p_token_id uuid, p_trap jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
  e jsonb;
  first_ boolean := true;
begin
  if jsonb_typeof(p_trap) is distinct from 'object'
    or p_trap - 'zone_id' - 'count' - 'rearms' - 'effect_key' - 'line_key' - 'events' <> '{}'::jsonb
    or jsonb_typeof(p_trap -> 'events') is distinct from 'array'
  then
    raise exception 'a trap is {zone_id, count, rearms, effect_key, line_key, events}' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if (p_trap ->> 'count')::int <> 1 and not exists (
    select 1 from public.board_secret_states s where s.board_id = p_board_id and s.zone_id = p_trap ->> 'zone_id'
  ) then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  insert into public.board_secret_states as s (board_id, zone_id, armed, times_sprung, pending_token_id, pending_key)
  values (
    p_board_id, p_trap ->> 'zone_id', (p_trap ->> 'rearms')::boolean, (p_trap ->> 'count')::int, p_token_id,
    (p_trap ->> 'effect_key')::uuid
  )
  on conflict (board_id, zone_id) do update
    set armed = excluded.armed, times_sprung = excluded.times_sprung,
        pending_token_id = excluded.pending_token_id, pending_key = excluded.pending_key
    where s.armed and s.pending_key is null and s.times_sprung = excluded.times_sprung - 1;
  if not found then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  for e in select x from jsonb_array_elements(p_trap -> 'events') x loop
    if jsonb_typeof(e) <> 'object'
      or e - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'body' <> '{}'::jsonb
      or e ->> 'kind' is distinct from 'narration' or e ->> 'visibility' is distinct from 'all'
    then
      raise exception 'the line of a trap is a narration for everybody' using errcode = '22023';
    end if;
    perform public.append_game_event(
      campaign, e ->> 'actor_kind', (e ->> 'actor_user_id')::uuid, (e ->> 'actor_seat_id')::uuid,
      'narration', 'all', null, e -> 'body', case when first_ then (p_trap ->> 'line_key')::uuid end
    );
    first_ := false;
  end loop;
end;
$$;

-- The effect of a trap is done: nothing is left to finish. Does nothing if the key is not the one the trap waits on.
create function public.board_trap_settle(p_board_id uuid, p_zone_id text, p_key uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.board_secret_states s set pending_token_id = null, pending_key = null
  where s.board_id = p_board_id and s.zone_id = p_zone_id and s.pending_key = p_key;
$$;

-- What the game master does to a zone that hides something: `rearm` and `disarm` a trap, which nobody else is told of
-- and which leave the version of the board as it is, or `found`, which marks it as found, with the difficulty it asks,
-- by each of `p_tokens` that is on the board and so tells the table (the version of the board moves).
create function public.board_secret_act(
  p_board_id uuid, p_zone_id text, p_action text, p_dc int, p_tokens uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.boards b where b.id = p_board_id) then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if p_action in ('rearm', 'disarm') then
    insert into public.board_secret_states as s (board_id, zone_id, armed)
    values (p_board_id, p_zone_id, p_action = 'rearm')
    on conflict (board_id, zone_id) do update set armed = excluded.armed;
  elsif p_action = 'found' then
    insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc, how)
    select p_board_id, p_zone_id, t.id, p_dc, p_dc, 'gm'
    from public.tokens t where t.board_id = p_board_id and t.id = any (p_tokens)
    on conflict (board_id, zone_id, token_id) do update
      set score = excluded.score, dc = excluded.dc, how = 'gm', noticed_at = now()
      where m.score is null or excluded.score > m.score;
    update public.boards set version = version + 1 where id = p_board_id;
  else
    raise exception 'an action is rearm, disarm or found' using errcode = '22023';
  end if;
end;
$$;

-- The moves of 20270720050000 and 20270720100000 with what a walk into a trap adds: `p_steps`, the zones of the kind
-- `trigger` that the token stepped on, and `p_trap`, the trap that went off. They are written after the move and its
-- marks, by the same transaction; a caller that sends none writes exactly as before.
drop function public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int);

create function public.board_move_noticing(
  p_board_id uuid,
  p_token_id uuid,
  p_x int,
  p_y int,
  p_version int,
  p_explored text,
  p_seen uuid[],
  p_marks jsonb,
  p_combat uuid default null,
  p_round int default null,
  p_position int default null,
  p_feet int default null,
  p_snapshot jsonb default null,
  p_secret jsonb default null,
  p_schema_version int default null,
  p_steps text[] default '{}',
  p_trap jsonb default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
  new_version int;
begin
  if (p_snapshot is null) <> (p_secret is null) or (p_snapshot is null) <> (p_schema_version is null) then
    raise exception 'a map to write needs its snapshot, its secret and its schema version' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.turn_state_lock(campaign);
  if p_combat is null then
    new_version := public.board_apply_move(p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen);
  else
    new_version := public.board_apply_move(
      p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen, p_combat, p_round, p_position, p_feet
    );
  end if;
  perform public.board_keep_marks(p_board_id, p_token_id, p_marks);
  perform public.board_keep_steps(p_board_id, p_token_id, p_steps);
  if p_trap is not null then
    perform public.board_spring_trap(p_board_id, p_token_id, p_trap);
  end if;
  if p_snapshot is not null then
    new_version := public.board_apply_door(
      p_board_id, new_version, p_schema_version, p_snapshot, p_secret, p_explored, p_seen
    );
  end if;
  return new_version;
end;
$$;

drop function public.board_move_attacked(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int, uuid, jsonb, jsonb, jsonb, jsonb, boolean, jsonb, jsonb, jsonb, int);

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
  p_schema_version int default null,
  p_steps text[] default '{}',
  p_trap jsonb default null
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
  perform public.board_keep_steps(p_board_id, p_token_id, p_steps);
  if p_trap is not null then
    perform public.board_spring_trap(p_board_id, p_token_id, p_trap);
  end if;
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
  public.board_keep_steps(uuid, uuid, text[]),
  public.board_spring_trap(uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
revoke execute on function
  public.board_trap_settle(uuid, text, uuid),
  public.board_secret_act(uuid, text, text, int, uuid[]),
  public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int, text[], jsonb),
  public.board_move_attacked(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int, uuid, jsonb, jsonb, jsonb, jsonb, boolean, jsonb, jsonb, jsonb, int, text[], jsonb)
  from public, anon, authenticated;
grant execute on function
  public.board_trap_settle(uuid, text, uuid),
  public.board_secret_act(uuid, text, text, int, uuid[]),
  public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int, text[], jsonb),
  public.board_move_attacked(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int, uuid, jsonb, jsonb, jsonb, jsonb, boolean, jsonb, jsonb, jsonb, int, text[], jsonb)
  to service_role;
