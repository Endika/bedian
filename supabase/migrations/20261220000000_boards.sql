-- A board is the table of one scene of a campaign: a copy of a library map, its tokens, and a version
-- that moves with every change so that two people cannot both act on the same state.

-- Whether a map snapshot is safe to show to players. Packed edges hold two four-bit values per byte
-- and every value from 6 up is a secret door (or nothing at all), so none may appear; there are no
-- zones and no tokens either: the tokens live in their own table, under their own policies.
-- It stays executable by everyone: a check constraint runs with the privileges of the writer.
create function public.board_snapshot_is_public(snapshot jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  packed bytea;
  octet int;
begin
  if jsonb_typeof(snapshot) is distinct from 'object'
    or jsonb_typeof(snapshot -> 'edges') is distinct from 'string'
    or jsonb_typeof(snapshot -> 'zones') is distinct from 'array'
    or jsonb_typeof(snapshot -> 'tokens') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(snapshot -> 'zones') > 0 or jsonb_array_length(snapshot -> 'tokens') > 0 then
    return false;
  end if;
  begin
    packed := decode(snapshot ->> 'edges', 'base64');
  exception when others then
    return false;
  end;
  for i in 0 .. length(packed) - 1 loop
    octet := get_byte(packed, i);
    if (octet >> 4) >= 6 or (octet & 15) >= 6 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- What the players may see of the map. It has the shape of `maps.data`, read with `schema_version`.
  map_snapshot jsonb not null check (
    octet_length(map_snapshot::text) <= 65536 and public.board_snapshot_is_public(map_snapshot)
  ),
  schema_version int not null check (schema_version >= 1),
  background_asset_id uuid,
  version int not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp()
);

create index boards_campaign_id_idx on public.boards (campaign_id);

-- Only the game master and the server read this: the whole map, real secret doors and zones included.
create table public.board_secrets (
  board_id uuid primary key references public.boards (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 65536)
);

create table public.tokens (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  side text not null check (side in ('party', 'foe', 'neutral', 'ambient')),
  -- The person who moves it; the game master moves the rest. The token outlives the person.
  owner_id uuid references auth.users (id) on delete set null,
  character_id uuid references public.characters (id) on delete set null,
  x int not null check (x between 0 and 59),
  y int not null check (y between 0 and 59),
  size int not null check (size between 1 and 4),
  -- The size category of the creature; `size` is the side of its square and must agree with it.
  category text not null default 'medium' check (category in ('tiny', 'small', 'medium', 'large', 'huge', 'gargantuan')),
  label text not null default '' check (char_length(label) <= 40 and label !~ '[[:cntrl:]]'),
  -- The most feet one move may cost; the turn economy of combat comes later.
  speed_feet int not null default 30 check (speed_feet between 0 and 1000),
  light jsonb check (light is null or (jsonb_typeof(light) = 'object' and octet_length(light::text) <= 512)),
  visible_to_party boolean not null default false,
  hidden boolean not null default false,
  check (size = case category when 'large' then 2 when 'huge' then 3 when 'gargantuan' then 4 else 1 end)
);

create index tokens_board_id_idx on public.tokens (board_id);
create index tokens_owner_id_idx on public.tokens (owner_id);
create index tokens_character_id_idx on public.tokens (character_id);

alter table public.boards enable row level security;
alter table public.board_secrets enable row level security;
alter table public.tokens enable row level security;

-- Players never write: moves go through the `board` Edge Function, which uses the service role and
-- does not go through these grants. The game master writes their own table, with the policies below.
revoke all on public.boards, public.board_secrets, public.tokens from public, anon, authenticated;
grant select, delete on public.boards, public.tokens to authenticated;
grant select, insert, update, delete on public.board_secrets to authenticated;
grant insert (id, campaign_id, map_snapshot, schema_version, background_asset_id) on public.boards to authenticated;
grant update (map_snapshot, schema_version, background_asset_id) on public.boards to authenticated;
grant insert (
  id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, light, visible_to_party, hidden
) on public.tokens to authenticated;
grant update (
  side, owner_id, character_id, x, y, size, category, label, speed_feet, light, visible_to_party, hidden
) on public.tokens to authenticated;

create policy boards_select_member on public.boards
  for select to authenticated
  using (campaign_id in (select public.my_campaign_ids()));

create policy boards_insert_gm on public.boards
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id));

create policy boards_update_gm on public.boards
  for update to authenticated
  using (public.is_campaign_gm(campaign_id))
  with check (public.is_campaign_gm(campaign_id));

create policy boards_delete_gm on public.boards
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

create policy board_secrets_gm on public.board_secrets
  for all to authenticated
  using (board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id)))
  with check (board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id)));

-- The game master sees every token. A player sees their side's tokens and the neutral ones that
-- belong to the scenery, and a foe or a neutral only once the party sees it; a hidden token is
-- hidden from players, whatever else is true, unless it is of the party.
create policy tokens_select on public.tokens
  for select to authenticated
  using (
    board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id))
    or (
      board_id in (
        select b.id from public.boards b where b.campaign_id in (select public.my_campaign_ids())
      )
      and (side = 'party' or (not hidden and (side = 'ambient' or visible_to_party)))
    )
  );

create policy tokens_insert_gm on public.tokens
  for insert to authenticated
  with check (board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id)));

create policy tokens_update_gm on public.tokens
  for update to authenticated
  using (board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id)))
  with check (board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id)));

create policy tokens_delete_gm on public.tokens
  for delete to authenticated
  using (board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id)));

create function public.boards_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('boards:' || new.campaign_id::text, 0));
  if (select count(*) from public.boards where campaign_id = new.campaign_id) >= 20 then
    raise exception 'board limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke execute on function public.boards_limit() from public, anon, authenticated;

create trigger boards_limit_per_campaign
  before insert on public.boards
  for each row execute function public.boards_limit();

create function public.tokens_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('tokens:' || new.board_id::text, 0));
  if (select count(*) from public.tokens where board_id = new.board_id) >= 300 then
    raise exception 'token limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke execute on function public.tokens_limit() from public, anon, authenticated;

create trigger tokens_limit_per_board
  before insert on public.tokens
  for each row execute function public.tokens_limit();

-- Any change to the board moves its version, so whoever acted on an older state is turned back.
create function public.boards_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  if new.version = old.version then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

revoke execute on function public.boards_touch() from public, anon, authenticated;

create trigger boards_touch_version
  before update on public.boards
  for each row execute function public.boards_touch();

-- A game master may not write the version column, so the bump runs as the owner; the token change
-- itself has already passed the policies of tokens.
create function public.tokens_touch_board()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.boards set version = version + 1 where id = coalesce(new.board_id, old.board_id);
  return null;
end;
$$;

revoke execute on function public.tokens_touch_board() from public, anon, authenticated;

create trigger tokens_touch_board_version
  after insert or update or delete on public.tokens
  for each row execute function public.tokens_touch_board();

-- The two writes of the `board` function. Each locks the board, refuses a version other than the one
-- the caller saw (40001) and answers the new version. They run as the service role only.
create function public.board_apply_move(
  p_board_id uuid,
  p_token_id uuid,
  p_x int,
  p_y int,
  p_version int
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_version int;
begin
  select version into current_version from public.boards where id = p_board_id for update;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  update public.tokens set x = p_x, y = p_y where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  return (select version from public.boards where id = p_board_id);
end;
$$;

create function public.board_apply_door(
  p_board_id uuid,
  p_version int,
  p_schema_version int,
  p_snapshot jsonb,
  p_secret jsonb
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_version int;
begin
  select version into current_version from public.boards where id = p_board_id for update;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  update public.boards set map_snapshot = p_snapshot, schema_version = p_schema_version where id = p_board_id;
  update public.board_secrets set data = p_secret where board_id = p_board_id;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function
  public.board_apply_move(uuid, uuid, int, int, int),
  public.board_apply_door(uuid, int, int, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.board_apply_move(uuid, uuid, int, int, int),
  public.board_apply_door(uuid, int, int, jsonb, jsonb)
  to service_role;
