-- The combat of a table (F4). A table has at most one combat; it lives from the moment the game master
-- starts it until it ends, and then it is gone, with its order. Its state is two tables nobody reads
-- or writes from the browser: `combats` (the round and the slot of the order whose turn it is) and
-- `combatants` (the order, and what each one has spent of its turn). The server does everything through
-- the functions below, each of which takes the advisory lock of the record of the campaign (the one
-- `append_game_event` takes) and the row of `turn_states` before anything else, and what a person sees
-- of it comes through the function that F4's server will add. The rules (how far a turn lets a token
-- go, what an attack does) are the server's: the database only keeps the order and counts what is spent.
--
-- Nothing here is reached before the server of the combat is deployed: a combat that nobody starts
-- changes no behaviour, and `claim_turn_step` hands out no step while a combat is on until the AI knows
-- how to play it.

-- What a line of the record about a combat may carry. A token is named by `{token_id, name}`, or by
-- null when the table does not know who it is ("Desconocido"); `twin` ties the two lines written when
-- the game master and the group see different things.
create function public.game_event_uuid_ok(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'string'
      and (p_value #>> '{}') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
    false
  );
$$;

create function public.game_event_text_ok(p_value jsonb, p_min int, p_max int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'string' and pg_catalog.char_length(p_value #>> '{}') between p_min and p_max,
    false
  );
$$;

create function public.game_event_slug_ok(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'string'
      and (p_value #>> '{}') ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'
      and pg_catalog.char_length(p_value #>> '{}') <= 40,
    false
  );
$$;

create function public.game_event_int_between(p_value jsonb, p_min int, p_max int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(p_value) = 'number'
      then (p_value #>> '{}')::numeric = pg_catalog.trunc((p_value #>> '{}')::numeric)
        and (p_value #>> '{}')::numeric between p_min and p_max
    else false
  end;
$$;

create function public.game_event_sig_ok(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'null'
      or (
        jsonb_typeof(p_value) = 'object'
        and p_value - 'token_id' - 'name' = '{}'::jsonb
        and public.game_event_uuid_ok(p_value -> 'token_id')
        and public.game_event_text_ok(p_value -> 'name', 1, 80)
      ),
    false
  );
$$;

revoke execute on function
  public.game_event_uuid_ok(jsonb),
  public.game_event_text_ok(jsonb, int, int),
  public.game_event_slug_ok(jsonb),
  public.game_event_int_between(jsonb, int, int),
  public.game_event_sig_ok(jsonb)
  from public, anon, authenticated;

-- Three new kinds, safe for a reader that skips the kinds it does not know.
create or replace function public.game_event_body_ok(p_kind text, p_body jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_body) = 'object' and case p_kind
      when 'message' then
        p_body - 'style' - 'text' - 'token_id' = '{}'::jsonb
        and p_body ->> 'style' in ('action', 'speech', 'ooc')
        and (not p_body ? 'token_id'
          or (p_body ->> 'token_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 2000
      when 'narration' then
        p_body - 'text' - 'speaker' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 4000
        and (not p_body ? 'speaker'
          or (jsonb_typeof(p_body -> 'speaker') = 'string'
            and pg_catalog.char_length(p_body ->> 'speaker') between 1 and 80))
      when 'roll' then
        p_body - 'roll_id' - 'spec' - 'purpose' - 'sealed' - 'hidden' - 'total' - 'success' = '{}'::jsonb
        and (p_body ->> 'roll_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and jsonb_typeof(p_body -> 'spec') = 'string'
        and pg_catalog.char_length(p_body ->> 'spec') between 1 and 64
        and jsonb_typeof(p_body -> 'purpose') = 'string'
        and pg_catalog.char_length(p_body ->> 'purpose') <= 80
        and jsonb_typeof(p_body -> 'sealed') = 'boolean'
        and (case when (p_body ->> 'sealed')::boolean
          then p_body ->> 'hidden' in ('gm', 'self')
            and not p_body ? 'total' and not p_body ? 'success'
          else not p_body ? 'hidden'
            and public.game_event_integer(p_body -> 'total')
            and p_body ? 'success' and jsonb_typeof(p_body -> 'success') in ('boolean', 'null')
          end)
      when 'roll_revealed' then
        p_body - 'roll_id' - 'total' - 'success' = '{}'::jsonb
        and (p_body ->> 'roll_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.game_event_integer(p_body -> 'total')
        and p_body ? 'success' and jsonb_typeof(p_body -> 'success') in ('boolean', 'null')
      when 'speech' then
        p_body - 'token_id' - 'name' - 'text' = '{}'::jsonb
        and (p_body ->> 'token_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and jsonb_typeof(p_body -> 'name') = 'string'
        and pg_catalog.char_length(p_body ->> 'name') between 1 and 80
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 400
      when 'combat' then
        p_body - 'combat_id' - 'step' - 'round' - 'who' - 'group' - 'reason' - 'twin' = '{}'::jsonb
        and public.game_event_uuid_ok(p_body -> 'combat_id')
        and jsonb_typeof(p_body -> 'step') = 'string'
        and p_body ->> 'step' in ('start', 'round', 'turn', 'end')
        and public.game_event_int_between(p_body -> 'round', 1, 10000)
        and (not p_body ? 'who' or public.game_event_sig_ok(p_body -> 'who'))
        and (not p_body ? 'group' or public.game_event_int_between(p_body -> 'group', 1, 100))
        and (not p_body ? 'reason'
          or (jsonb_typeof(p_body -> 'reason') = 'string' and p_body ->> 'reason' in ('gm', 'no_foes')))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'combat_roll' then
        p_body - 'roll_id' - 'what' - 'who' - 'spec' - 'total' - 'natural' - 'label' - 'target' - 'against'
          - 'outcome' - 'range' - 'damage' - 'surprised' - 'group' - 'twin' = '{}'::jsonb
        and public.game_event_uuid_ok(p_body -> 'roll_id')
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in ('initiative', 'attack', 'save', 'death_save', 'check')
        and p_body ? 'who' and public.game_event_sig_ok(p_body -> 'who')
        and public.game_event_text_ok(p_body -> 'spec', 1, 64)
        and public.game_event_int_between(p_body -> 'total', -10000, 10000)
        and (not p_body ? 'natural' or public.game_event_int_between(p_body -> 'natural', 0, 1000))
        and (not p_body ? 'label' or public.game_event_text_ok(p_body -> 'label', 1, 80))
        and (not p_body ? 'target' or public.game_event_sig_ok(p_body -> 'target'))
        and (not p_body ? 'against' or public.game_event_int_between(p_body -> 'against', -100, 1000))
        and (not p_body ? 'outcome'
          or (jsonb_typeof(p_body -> 'outcome') = 'string'
            and p_body ->> 'outcome' in ('hit', 'miss', 'crit', 'success', 'failure')))
        and (not p_body ? 'range'
          or (jsonb_typeof(p_body -> 'range') = 'string' and p_body ->> 'range' in ('melee', 'ranged')))
        and (not p_body ? 'damage'
          or (
            jsonb_typeof(p_body -> 'damage') = 'object'
            and (p_body -> 'damage') - 'roll_id' - 'spec' - 'total' - 'damage_type_id' = '{}'::jsonb
            and public.game_event_uuid_ok(p_body -> 'damage' -> 'roll_id')
            and public.game_event_text_ok(p_body -> 'damage' -> 'spec', 1, 64)
            and public.game_event_int_between(p_body -> 'damage' -> 'total', -10000, 10000)
            and public.game_event_slug_ok(p_body -> 'damage' -> 'damage_type_id')
          ))
        and (not p_body ? 'surprised' or jsonb_typeof(p_body -> 'surprised') = 'boolean')
        and (not p_body ? 'group' or public.game_event_int_between(p_body -> 'group', 1, 100))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'combat_effect' then
        p_body - 'what' - 'who' - 'by' - 'amount' - 'damage_type_id' - 'condition_id' - 'action_id' - 'twin'
          = '{}'::jsonb
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in (
          'damage', 'heal', 'down', 'dying', 'stable', 'dead', 'condition_on', 'condition_off', 'action'
        )
        and p_body ? 'who' and public.game_event_sig_ok(p_body -> 'who')
        and (not p_body ? 'by' or public.game_event_sig_ok(p_body -> 'by'))
        and (not p_body ? 'amount' or public.game_event_int_between(p_body -> 'amount', 0, 100000))
        and (not p_body ? 'damage_type_id' or public.game_event_slug_ok(p_body -> 'damage_type_id'))
        and (not p_body ? 'condition_id' or public.game_event_slug_ok(p_body -> 'condition_id'))
        and (not p_body ? 'action_id'
          or (jsonb_typeof(p_body -> 'action_id') = 'string'
            and p_body ->> 'action_id' in ('dash', 'disengage', 'dodge')))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      else false
    end,
    false
  );
$$;

alter table public.game_events drop constraint game_events_kind_check;
alter table public.game_events add constraint game_events_kind_check
  check (kind in ('message', 'narration', 'roll', 'roll_revealed', 'speech', 'combat', 'combat_roll', 'combat_effect'));

alter table public.table_notices drop constraint table_notices_kind_check;
alter table public.table_notices add constraint table_notices_kind_check
  check (kind in ('board', 'boards', 'rolls', 'seats', 'narrations', 'events', 'turn', 'combat'));

create table public.combats (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  round int not null default 1 check (round >= 1),
  -- The slot of the order whose turn it is; a group of identical creatures shares one.
  turn_position int not null check (turn_position >= 1),
  -- The step of the AI for this turn is over and the turn only waits to be passed on.
  turn_done boolean not null default false,
  -- Moves with every change of the combat or of its combatants, and says so in a notice.
  version int not null default 1 check (version >= 1),
  started_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index combats_campaign_id_idx on public.combats (campaign_id);
create index combats_board_id_idx on public.combats (board_id);
create index combats_started_by_idx on public.combats (started_by) where started_by is not null;

create table public.combatants (
  combat_id uuid not null references public.combats (id) on delete cascade,
  token_id uuid not null references public.tokens (id) on delete cascade,
  position int not null check (position >= 1),
  initiative int not null,
  -- To break a tie.
  initiative_bonus int not null default 0,
  surprised boolean not null default false,
  controller text not null check (controller in ('gm', 'player', 'companion')),
  seat_id uuid references public.campaign_seats (id) on delete cascade,
  -- What it has spent of its turn. The rules say the limit; the database only counts. A reaction is
  -- spent outside its own turn too, and it and the dodge are renewed when its own turn begins.
  moved_feet int not null default 0 check (moved_feet >= 0),
  dashes smallint not null default 0 check (dashes >= 0),
  action_used boolean not null default false,
  bonus_used boolean not null default false,
  attacks_made smallint not null default 0 check (attacks_made >= 0),
  disengaged boolean not null default false,
  dodging boolean not null default false,
  reaction_used boolean not null default false,
  primary key (combat_id, token_id),
  check ((controller = 'companion') = (seat_id is not null))
);

create index combatants_token_id_idx on public.combatants (token_id);
create index combatants_seat_id_idx on public.combatants (seat_id) where seat_id is not null;
create index combatants_position_idx on public.combatants (combat_id, position);

-- Closed: no policy, and nobody but the server's functions and its service role touches them.
alter table public.combats enable row level security;
alter table public.combatants enable row level security;
revoke all on public.combats, public.combatants from public, anon, authenticated;

create function public.combats_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.version = old.version then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

revoke execute on function public.combats_touch() from public, anon, authenticated;

create trigger combats_touch_version
  before update on public.combats
  for each row execute function public.combats_touch();

create function public.table_notice_combat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid := coalesce(new.campaign_id, old.campaign_id);
begin
  perform public.table_notice(campaign, 'combat', campaign, 1);
  return null;
end;
$$;

revoke execute on function public.table_notice_combat() from public, anon, authenticated;

create trigger table_notice_combat
  after insert or update or delete on public.combats
  for each row execute function public.table_notice_combat();

-- The turn of the table the combat leaves behind. Whatever ends it (the game master, the last foe, or
-- the board it was on being deleted) gives the table back to the players, unless a step of the AI holds
-- the lease: that step's own finish does it.
create function public.combats_released()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.turn_states set
    combat_id = null,
    phase = case when lease_id is null then 'players' else phase end,
    gm_step = case when lease_id is null then null else gm_step end,
    proposal_id = case when lease_id is null then null else proposal_id end,
    companion_after = case when lease_id is null then null else companion_after end,
    acting_seat_id = case when lease_id is null then null else acting_seat_id end,
    attempts = case when lease_id is null then 0 else attempts end,
    retry_at = case when lease_id is null then null else retry_at end,
    last_error = case when lease_id is null then null else last_error end,
    answering_upto = case when lease_id is null then null else answering_upto end,
    updated_at = now()
  where campaign_id = old.campaign_id and (combat_id is null or combat_id = old.id);
  return null;
end;
$$;

revoke execute on function public.combats_released() from public, anon, authenticated;

create trigger combats_released
  after delete on public.combats
  for each row execute function public.combats_released();

alter table public.turn_states
  add column combat_id uuid references public.combats (id) on delete set null;
create index turn_states_combat_id_idx on public.turn_states (combat_id) where combat_id is not null;
-- It says nothing secret: only that a combat is on.
grant select (combat_id) on public.turn_states to authenticated;

-- Internal helpers. Nobody but the functions below runs them.

-- Whether a person owns a token of the slot whose turn it is.
create function public.combat_turn_user_acts(p_campaign uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.combats c
    join public.combatants k on k.combat_id = c.id and k.position = c.turn_position
    join public.tokens t on t.id = k.token_id
    where c.campaign_id = p_campaign and t.owner_id = p_user
  );
$$;

-- The lines of a combat go into the record in order, as the actors they name, through the function that
-- numbers them. The key, if there is one, is the first line's: it is what makes repeating a request a
-- no-op. A line that is not about a combat is refused.
create function public.combat_append_events(p_campaign uuid, p_events jsonb, p_key uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  events jsonb := coalesce(p_events, '[]'::jsonb);
  e jsonb;
  appended int := 0;
begin
  if jsonb_typeof(events) <> 'array' or jsonb_array_length(events) > 100 then
    raise exception 'the events of a combat are a list of at most 100' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(events) x loop
    if jsonb_typeof(e) <> 'object' or (
      e - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'audience_user_id' - 'body'
        <> '{}'::jsonb
      or e ->> 'kind' is null or e ->> 'kind' not in ('combat', 'combat_roll', 'combat_effect')
    ) then
      raise exception 'an event that is not of a combat' using errcode = '22023';
    end if;
    perform public.append_game_event(
      p_campaign, e ->> 'actor_kind', (e ->> 'actor_user_id')::uuid, (e ->> 'actor_seat_id')::uuid,
      e ->> 'kind', e ->> 'visibility', (e ->> 'audience_user_id')::uuid, e -> 'body',
      case when appended = 0 then p_key end
    );
    appended := appended + 1;
  end loop;
  return appended;
end;
$$;

-- The order of a combat: every token must be on its board, a seat must be of its campaign, and the slot of
-- a combatant that is already in keeps what it has spent. Anyone not in the list is out.
create function public.combat_set_combatants(p_combat uuid, p_combatants jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats;
  incoming jsonb := coalesce(p_combatants, '[]'::jsonb);
  e jsonb;
begin
  select * into c from public.combats where id = p_combat;
  if jsonb_typeof(incoming) <> 'array' or jsonb_array_length(incoming) not between 1 and 200 then
    raise exception 'the order of a combat is a list of 1 to 200' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(incoming) x loop
    if jsonb_typeof(e) <> 'object'
      or e - 'token_id' - 'position' - 'initiative' - 'initiative_bonus' - 'surprised' - 'controller' - 'seat_id'
        <> '{}'::jsonb
    then
      raise exception 'a combatant is {token_id, position, initiative, controller, ...}' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.tokens t where t.id = (e ->> 'token_id')::uuid and t.board_id = c.board_id
    ) then
      raise exception 'no such token' using errcode = 'P0002';
    end if;
    if e ->> 'seat_id' is not null and not exists (
      select 1 from public.campaign_seats s where s.id = (e ->> 'seat_id')::uuid and s.campaign_id = c.campaign_id
    ) then
      raise exception 'no such seat' using errcode = 'P0002';
    end if;
  end loop;

  delete from public.combatants k
  where k.combat_id = p_combat
    and k.token_id not in (select (x ->> 'token_id')::uuid from jsonb_array_elements(incoming) x);
  insert into public.combatants (
    combat_id, token_id, position, initiative, initiative_bonus, surprised, controller, seat_id
  )
  select p_combat, (x ->> 'token_id')::uuid, (x ->> 'position')::int, (x ->> 'initiative')::int,
         coalesce((x ->> 'initiative_bonus')::int, 0), coalesce((x ->> 'surprised')::boolean, false),
         x ->> 'controller', (x ->> 'seat_id')::uuid
  from jsonb_array_elements(incoming) x
  on conflict (combat_id, token_id) do update set
    position = excluded.position, initiative = excluded.initiative,
    initiative_bonus = excluded.initiative_bonus, surprised = excluded.surprised,
    controller = excluded.controller, seat_id = excluded.seat_id;
end;
$$;

-- The table is given to whoever owns the slot whose turn it is: a game master's slot to the game master
-- (the AI, or a person in a table that has one), a companion's to its seat and a player's to the players.
-- The turn of the table is a new round of `turn_states`, so a lease of the one before is never taken for
-- this one.
create function public.combat_enter_turn(p_combat uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats;
  slot public.combatants;
  mode text;
begin
  select * into c from public.combats where id = p_combat;
  select k.* into slot from public.combatants k
  where k.combat_id = p_combat and k.position = c.turn_position
  order by (k.controller = 'player') desc, (k.controller = 'companion') desc, k.token_id
  limit 1;
  select g.gm_mode into mode from public.campaigns g where g.id = c.campaign_id;
  update public.turn_states set
    round = round + 1,
    phase = case slot.controller when 'player' then 'players' when 'companion' then 'companions' else 'gm' end,
    gm_step = case when slot.controller = 'gm' or slot.controller is null
      then case when mode = 'humano' then 'person' else 'ai' end end,
    acting_seat_id = case when slot.controller = 'companion' then slot.seat_id end,
    proposal_id = null, opened_by = null, opened_seq = null, answering_upto = null, companion_after = null,
    attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
    updated_at = now()
  where campaign_id = c.campaign_id;
end;
$$;

-- The only way to a combat: the lock of the record and the row of the turn first, then the combat.
create function public.combat_lock(p_combat uuid)
returns public.combats
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
  c public.combats;
begin
  select k.campaign_id into campaign from public.combats k where k.id = p_combat;
  if campaign is null then
    return null;
  end if;
  perform public.turn_state_lock(campaign);
  select * into c from public.combats k where k.id = p_combat for update;
  return c;
end;
$$;

revoke execute on function
  public.combat_turn_user_acts(uuid, uuid),
  public.combat_append_events(uuid, jsonb, uuid),
  public.combat_set_combatants(uuid, jsonb),
  public.combat_enter_turn(uuid),
  public.combat_lock(uuid)
  from public, anon, authenticated, service_role;

-- Starts the combat of a table on its active board. `p_combatants` is the order: [{token_id, position,
-- initiative, initiative_bonus, surprised, controller, seat_id}]. Refused if there is a combat already
-- (`combat_running`) or the board is not the active one. If nobody holds a lease the first turn begins
-- at once; if a step of the AI holds it (the AI said `start_combat` in its turn) the turn begins when
-- that step is over. `p_started_by` is the person who started it, none if the AI did. Says the id of the combat.
create function public.combat_begin(
  p_campaign uuid,
  p_board uuid,
  p_combatants jsonb,
  p_events jsonb,
  p_started_by uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
  id_ uuid;
  first_position int;
begin
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    raise exception 'combat_running' using errcode = '55000';
  end if;
  if not exists (
    select 1 from public.campaigns c where c.id = p_campaign and c.active_board_id = p_board
  ) then
    raise exception 'not_active_board' using errcode = '22023';
  end if;
  insert into public.combats (campaign_id, board_id, turn_position, started_by)
  values (p_campaign, p_board, 1, p_started_by)
  returning id into id_;
  perform public.combat_set_combatants(id_, p_combatants);
  select min(k.position) into first_position from public.combatants k where k.combat_id = id_;
  update public.combats set turn_position = first_position where id = id_;
  update public.turn_states set combat_id = id_ where campaign_id = p_campaign;
  perform public.combat_append_events(p_campaign, p_events, null);
  if state.lease_id is null then
    perform public.combat_enter_turn(id_);
  end if;
  return id_;
end;
$$;

-- Creatures join (or leave) the order in the middle of a combat: `p_combatants` is the whole new order.
-- Whoever was at the slot of this turn keeps the turn, wherever the new order puts them; if all of them are
-- gone the turn goes to the next slot after. Says {applied, reason} where the reason is 'turn_moved'
-- if the turn is not the one the caller saw.
create function public.combat_join(p_combat uuid, p_round int, p_position int, p_combatants jsonb, p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
  holders uuid[];
  new_position int;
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
  if new_position <> c.turn_position then
    update public.combats set turn_done = false where id = c.id;
    perform public.combat_enter_turn(c.id);
  end if;
  return jsonb_build_object('applied', true, 'round', c.round, 'position', new_position);
end;
$$;

-- What happens in a turn, in one transaction: hit points, conditions and the like of the tokens (`p_tokens`:
-- [{id, hp_current, conditions, exhaustion, death_successes, death_failures, stable}], each key optional),
-- the hit points of the sheets of the characters among them (`p_sheets`: [{character_id, current,
-- temporary}]), what is spent (`p_spent`: [{token_id, moved_feet, dashes, attacks_made} to add and
-- {action_used, bonus_used, disengaged, dodging, reaction_used} to set], each key optional) and the lines of
-- the record. The key is the one of the first line: asking again with it changes nothing and says
-- 'replayed'. Nothing is applied either if the turn is not the one the caller saw ('turn_moved') or the
-- board is not at the version it saw ('stale'). Says {applied, reason, board_version}.
create function public.combat_apply(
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

  for e in select x from jsonb_array_elements(tokens_) x loop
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
    where t.id = (e ->> 'id')::uuid and t.board_id = c.board_id;
    if not found then
      raise exception 'no such token' using errcode = 'P0002';
    end if;
  end loop;

  for e in select x from jsonb_array_elements(sheets) x loop
    if jsonb_typeof(e) <> 'object' or e - 'character_id' - 'current' - 'temporary' <> '{}'::jsonb then
      raise exception 'a sheet change is {character_id, current, temporary}' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.tokens t where t.character_id = (e ->> 'character_id')::uuid and t.board_id = c.board_id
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

  if jsonb_array_length(tokens_) > 0 then
    -- Each row touched the version of the board once; the board has changed once.
    update public.boards set version = p_board_version + 1 where id = c.board_id and version <> p_board_version + 1;
    board_version := p_board_version + 1;
  end if;
  perform public.combat_append_events(c.campaign_id, p_events, p_request_key);
  update public.combats set version = version + 1 where id = c.id;
  return jsonb_build_object('applied', true, 'board_version', board_version);
end;
$$;

-- Passes the turn: the slot after this one in this round, or the first of the next. Says {applied, reason,
-- round, position}; 'turn_moved' if the turn is not the one the caller saw, so two calls in a row pass it
-- once. What the new slot spent in its last turn is renewed, and the table goes to whoever owns it.
create function public.combat_advance(
  p_combat uuid,
  p_round int,
  p_position int,
  p_next_round int,
  p_next_position int,
  p_events jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
begin
  if c.id is null or c.round <> p_round or c.turn_position <> p_position then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if not (
    (p_next_round = c.round and p_next_position > c.turn_position) or p_next_round = c.round + 1
  ) or not exists (
    select 1 from public.combatants k where k.combat_id = c.id and k.position = p_next_position
  ) then
    raise exception 'that is not the turn that follows' using errcode = '22023';
  end if;
  update public.combatants set
    moved_feet = 0, dashes = 0, action_used = false, bonus_used = false, attacks_made = 0,
    disengaged = false, dodging = false, reaction_used = false
  where combat_id = c.id and position = p_next_position;
  update public.combats set
    round = p_next_round, turn_position = p_next_position, turn_done = false, version = version + 1
  where id = c.id;
  perform public.combat_append_events(c.campaign_id, p_events, null);
  perform public.combat_enter_turn(c.id);
  return jsonb_build_object('applied', true, 'round', p_next_round, 'position', p_next_position);
end;
$$;

-- Ends the combat: its last lines go into the record, it and its order are deleted and the table goes back
-- to the players (the trigger of the delete does that, and leaves a step that holds a lease to finish it).
-- Says whether there was a combat.
create function public.combat_finish(p_combat uuid, p_events jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
begin
  if c.id is null then
    return false;
  end if;
  perform public.combat_append_events(c.campaign_id, p_events, null);
  delete from public.combats where id = c.id;
  return true;
end;
$$;

-- A move that spends the feet of the turn in the same transaction: the move of the board, and the feet of
-- the combatant. The token must be of the slot whose turn it is, in the turn the caller saw ('the turn has
-- moved', 55000). The limit is the server's; two moves at once meet in the version of the board.
create function public.board_apply_move(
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
  p_feet int
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
  new_version int;
begin
  if p_feet is null or p_feet not between 0 and 1000 then
    raise exception 'a move costs 0 to 1000 feet' using errcode = '22023';
  end if;
  if c.id is null or c.round <> p_round or c.turn_position <> p_position or c.board_id <> p_board_id then
    raise exception 'the turn has moved' using errcode = '55000';
  end if;
  if not exists (
    select 1 from public.combatants k
    where k.combat_id = c.id and k.token_id = p_token_id and k.position = c.turn_position
  ) then
    raise exception 'it is not the turn of that token' using errcode = '55000';
  end if;
  new_version := public.board_apply_move(p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen);
  update public.combatants set moved_feet = moved_feet + p_feet where combat_id = c.id and token_id = p_token_id;
  update public.combats set version = version + 1 where id = c.id;
  return new_version;
end;
$$;

revoke execute on function
  public.combat_begin(uuid, uuid, jsonb, jsonb, uuid),
  public.combat_join(uuid, int, int, jsonb, jsonb),
  public.combat_apply(uuid, int, int, uuid, uuid, int, jsonb, jsonb, jsonb, jsonb),
  public.combat_advance(uuid, int, int, int, int, jsonb),
  public.combat_finish(uuid, jsonb),
  public.board_apply_move(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int)
  from public, anon, authenticated;
grant execute on function
  public.combat_begin(uuid, uuid, jsonb, jsonb, uuid),
  public.combat_join(uuid, int, int, jsonb, jsonb),
  public.combat_apply(uuid, int, int, uuid, uuid, int, jsonb, jsonb, jsonb, jsonb),
  public.combat_advance(uuid, int, int, int, int, jsonb),
  public.combat_finish(uuid, jsonb),
  public.board_apply_move(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int)
  to service_role;

-- While a combat is on, only what the owner of a token of the slot in turn says or does in character
-- opens an answer (of the game master, inside that turn); anything else a person writes stays in the chat
-- for the game master to read in the next step.
create or replace function public.turn_opens_round(p_campaign uuid, p_user uuid, p_kind text, p_body jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_kind = 'message'
    and p_body ->> 'style' in ('action', 'speech')
    and case
      when exists (select 1 from public.combats k where k.campaign_id = p_campaign)
        then public.combat_turn_user_acts(p_campaign, p_user)
      else
        exists (select 1 from public.campaigns c where c.id = p_campaign and c.gm_mode = 'ia')
        or not exists (
          select 1 from public.campaign_members m
          where m.campaign_id = p_campaign and m.user_id = p_user and m.role = 'gm'
        )
    end;
$$;

create or replace function public.turn_open(p_campaign uuid, p_user uuid, p_seq bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
begin
  if state.campaign_id is null or state.phase <> 'players' then
    return false;
  end if;
  if state.combat_id is not null and not public.combat_turn_user_acts(p_campaign, p_user) then
    return false;
  end if;
  perform public.turn_start_round(p_campaign, p_user, p_seq);
  return true;
end;
$$;

-- No step is handed out while a combat is on: the AI does not play it yet.
create or replace function public.claim_turn_step(p_campaign uuid, p_lease_seconds int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
  campaign public.campaigns;
  seat public.campaign_seats;
  lease uuid := gen_random_uuid();
  upto bigint;
begin
  if p_lease_seconds is null or p_lease_seconds not between 1 and 600 then
    raise exception 'a lease lasts from 1 second to 10 minutes' using errcode = '22023';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or state.combat_id is not null then
    return null;
  end if;
  if state.busy_until is not null and state.busy_until <= now() then
    perform public.turn_record_failure(p_campaign, 'timeout', true);
    state := public.turn_state_lock(p_campaign);
  end if;
  if state.busy_until is not null or state.retry_at > now()
    or state.phase = 'players' or state.gm_step in ('review', 'person')
  then
    return null;
  end if;
  select * into campaign from public.campaigns c where c.id = p_campaign;

  if state.phase = 'gm' then
    if campaign.gm_mode = 'humano' then
      update public.turn_states set gm_step = 'person', attempts = 0, retry_at = null, updated_at = now()
      where campaign_id = p_campaign;
      return null;
    end if;
    select coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
      into upto;
    update public.turn_states set
      answering_upto = upto, busy_until = now() + make_interval(secs => p_lease_seconds),
      lease_id = lease, updated_at = now()
    where campaign_id = p_campaign;
    return jsonb_build_object(
      'step', 'gm', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
      'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'answering_upto', upto
    );
  end if;

  seat := public.turn_next_companion(p_campaign, state.companion_after);
  if seat.id is null then
    perform public.turn_settle(p_campaign);
    return null;
  end if;
  update public.turn_states set
    acting_seat_id = seat.id, busy_until = now() + make_interval(secs => p_lease_seconds),
    lease_id = lease, updated_at = now()
  where campaign_id = p_campaign;
  return jsonb_build_object(
    'step', 'companion', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
    'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'seat_id', seat.id
  );
end;
$$;

-- A combat is the turn of the table: the board it is on stays the active one, and nobody takes the group
-- to another until it ends. The advisory lock is the one of the record, which the start of a combat takes
-- too, so a combat and a change of board never cross.
create or replace function public.board_activate(p_board_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
begin
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || campaign::text, 0));
  if exists (select 1 from public.combats c where c.campaign_id = campaign) then
    raise exception 'combat_running' using errcode = '55000';
  end if;
  update public.campaigns c set active_board_id = p_board_id where c.id = campaign;
end;
$$;

-- Nor does a combat let tokens leave its board.
create or replace function public.board_apply_transfer(
  p_from uuid,
  p_from_version int,
  p_to uuid,
  p_to_version int,
  p_moves jsonb,
  p_from_secret jsonb,
  p_from_schema int,
  p_to_secret jsonb,
  p_to_schema int,
  p_from_explored text,
  p_from_seen uuid[],
  p_to_explored text,
  p_to_seen uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  moved int;
  campaign uuid;
begin
  if p_from = p_to then
    raise exception 'a board cannot be moved onto itself' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_from;
  if campaign is not null then
    perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || campaign::text, 0));
    if exists (select 1 from public.combats c where c.campaign_id = campaign) then
      raise exception 'combat_running' using errcode = '55000';
    end if;
  end if;
  if p_from < p_to then
    perform public.board_lock_at(p_from, p_from_version);
    perform public.board_lock_at(p_to, p_to_version);
  else
    perform public.board_lock_at(p_to, p_to_version);
    perform public.board_lock_at(p_from, p_from_version);
  end if;
  if (select campaign_id from public.boards where id = p_from)
     is distinct from (select campaign_id from public.boards where id = p_to) then
    raise exception 'the boards are of different campaigns' using errcode = 'P0002';
  end if;

  update public.tokens t
     set board_id = p_to, x = m.x, y = m.y, visible_to_party = false
    from jsonb_to_recordset(p_moves) as m (id uuid, x int, y int)
   where t.id = m.id and t.board_id = p_from;
  get diagnostics moved = row_count;
  if moved <> jsonb_array_length(p_moves) then
    raise exception 'no such token' using errcode = 'P0002';
  end if;

  if p_from_secret is not null then
    update public.board_secrets set data = p_from_secret where board_id = p_from;
    update public.boards set schema_version = p_from_schema where id = p_from;
  end if;
  if p_to_secret is not null then
    update public.board_secrets set data = p_to_secret where board_id = p_to;
    update public.boards set schema_version = p_to_schema where id = p_to;
  end if;
  perform public.board_apply_sight(p_from, p_from_explored, p_from_seen);
  perform public.board_apply_sight(p_to, p_to_explored, p_to_seen);
  -- Each moved row touched the version of the board it went to; the source never heard of it. Each board
  -- has changed once, and setting a value that is already there would only make the touch trigger move it again.
  update public.boards set version = p_from_version + 1 where id = p_from and version <> p_from_version + 1;
  update public.boards set version = p_to_version + 1 where id = p_to and version <> p_to_version + 1;
  return jsonb_build_object('from_version', p_from_version + 1, 'to_version', p_to_version + 1);
end;
$$;
