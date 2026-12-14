-- Seats and invitations (E2.2). A table has up to eight seats, each run by a person or by the AI.
-- A person's seat is filled by accepting a single-use invitation. Nobody writes either table
-- directly: every change goes through a function that checks the role first.

create table public.campaign_seats (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  controller text not null check (controller in ('player', 'ai')),
  user_id uuid references auth.users (id) on delete set null,
  character_id uuid references public.characters (id) on delete set null,
  position int not null check (position >= 1),
  created_at timestamptz not null default now(),
  constraint campaign_seats_ai_has_no_person check (controller = 'player' or user_id is null),
  constraint campaign_seats_position_unique unique (campaign_id, position)
);

create unique index campaign_seats_one_per_person on public.campaign_seats (campaign_id, user_id)
  where user_id is not null;
create index campaign_seats_user_id_idx on public.campaign_seats (user_id) where user_id is not null;
create index campaign_seats_character_id_idx on public.campaign_seats (character_id)
  where character_id is not null;

-- Only the hash of a token is stored, so a read of the table cannot reveal a usable link.
create table public.campaign_invites (
  token_hash bytea primary key,
  seat_id uuid not null references public.campaign_seats (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

create index campaign_invites_seat_id_idx on public.campaign_invites (seat_id);

alter table public.campaign_seats enable row level security;
alter table public.campaign_invites enable row level security;

revoke all on public.campaign_seats, public.campaign_invites from public, anon, authenticated;
grant select on public.campaign_seats to authenticated;

create policy campaign_seats_select_member on public.campaign_seats
  for select to authenticated
  using (campaign_id in (select public.my_campaign_ids()));

create function public.campaign_seats_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('seats:' || new.campaign_id::text, 0));
  if (select count(*) from public.campaign_seats where campaign_id = new.campaign_id) >= 8 then
    raise exception 'seat limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

create trigger campaign_seats_limit_per_campaign
  before insert on public.campaign_seats
  for each row execute function public.campaign_seats_limit();

-- A seat that loses its person (account deleted) loses their character too.
create function public.campaign_seats_clear_character()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is null then
    new.character_id := null;
  end if;
  return new;
end;
$$;

create trigger campaign_seats_clear_character_when_freed
  before update of user_id on public.campaign_seats
  for each row when (old.user_id is not null and new.user_id is null)
  execute function public.campaign_seats_clear_character();

create function public.add_seat(p_campaign uuid, p_controller text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if p_controller is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table adds seats' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || p_campaign::text, 0));
  insert into public.campaign_seats (campaign_id, controller, position)
  values (
    p_campaign,
    p_controller,
    coalesce((select max(position) from public.campaign_seats where campaign_id = p_campaign), 0) + 1
  )
  returning id into new_id;
  return new_id;
end;
$$;

-- Takes a person out of a table unless they run it.
create function public.drop_seat_member(p_campaign uuid, p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.campaign_members
  where campaign_id = p_campaign and user_id = p_user and role <> 'gm';
$$;

revoke execute on function public.drop_seat_member(uuid, uuid) from public, anon, authenticated;

create function public.remove_seat(p_seat uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table removes its seats' using errcode = '42501';
  end if;
  delete from public.campaign_seats where id = p_seat;
  if seat.user_id is not null then
    perform public.drop_seat_member(seat.campaign_id, seat.user_id);
  end if;
end;
$$;

-- Returns the token once, base64url without padding. Only its sha256 is kept.
create function public.create_invite(p_seat uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  seat public.campaign_seats;
  token text;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table invites to its seats' using errcode = '42501';
  end if;
  if seat.controller <> 'player' or seat.user_id is not null then
    raise exception 'only a free player seat takes an invitation' using errcode = '22023';
  end if;
  delete from public.campaign_invites where seat_id = p_seat and used_at is null;
  token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  insert into public.campaign_invites (token_hash, seat_id, created_by, expires_at)
  values (
    pg_catalog.sha256(convert_to(token, 'UTF8')),
    p_seat,
    (select auth.uid()),
    now() + interval '7 days'
  );
  return token;
end;
$$;

-- Every refusal is the same error, whatever the cause, so a token cannot be probed.
create function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  hash bytea;
  invite public.campaign_invites;
  seat public.campaign_seats;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_token is null then
    raise exception 'invalid invitation' using errcode = '22023';
  end if;
  hash := pg_catalog.sha256(convert_to(p_token, 'UTF8'));
  -- Seat before invitation, the order create_invite, release_seat and remove_seat lock in, so a
  -- gm re-inviting while someone accepts waits instead of deadlocking.
  select * into seat from public.campaign_seats
  where id = (select i.seat_id from public.campaign_invites i where i.token_hash = hash)
  for update;
  select * into invite from public.campaign_invites where token_hash = hash for update;
  if not found or invite.seat_id is distinct from seat.id or invite.used_at is not null
    or invite.expires_at <= now()
  then
    raise exception 'invalid invitation' using errcode = '22023';
  end if;
  if seat.controller <> 'player' or seat.user_id is not null
    or public.is_campaign_gm(seat.campaign_id)
    or exists (
      select 1 from public.campaign_seats
      where campaign_id = seat.campaign_id and user_id = uid
    )
  then
    raise exception 'invalid invitation' using errcode = '22023';
  end if;
  update public.campaign_seats set user_id = uid where id = seat.id;
  insert into public.campaign_members (campaign_id, user_id, role)
  values (seat.campaign_id, uid, 'player')
  on conflict do nothing;
  update public.campaign_invites set used_at = now() where token_hash = invite.token_hash;
  return seat.campaign_id;
exception
  when unique_violation then
    raise exception 'invalid invitation' using errcode = '22023';
end;
$$;

create function public.set_seat_character(p_seat uuid, p_character uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or uid is null or seat.user_id is distinct from uid then
    raise exception 'only the person in a seat picks its character' using errcode = '42501';
  end if;
  if p_character is not null then
    if not exists (
      select 1 from public.characters where id = p_character and owner_id = uid
    ) then
      raise exception 'not your character' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.characters ch
      join public.campaigns c on c.id = seat.campaign_id
      where ch.id = p_character and ch.profile_id = c.profile_id
    ) then
      raise exception 'the character belongs to another ruleset' using errcode = '22023';
    end if;
  end if;
  update public.campaign_seats set character_id = p_character where id = p_seat;
end;
$$;

create function public.leave_seat(p_seat uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or uid is null or seat.user_id is distinct from uid then
    raise exception 'only the person in a seat leaves it' using errcode = '42501';
  end if;
  update public.campaign_seats set user_id = null, character_id = null where id = p_seat;
  perform public.drop_seat_member(seat.campaign_id, uid);
end;
$$;

create function public.release_seat(p_seat uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table releases its seats' using errcode = '42501';
  end if;
  if seat.controller <> 'player' then
    raise exception 'only a player seat is released' using errcode = '22023';
  end if;
  delete from public.campaign_invites where seat_id = p_seat and used_at is null;
  update public.campaign_seats set user_id = null, character_id = null where id = p_seat;
  if seat.user_id is not null then
    perform public.drop_seat_member(seat.campaign_id, seat.user_id);
  end if;
end;
$$;

-- Members cannot read each other's profiles or characters, so this is how a table learns who sits
-- where: the display name and the character's name, never an email or the rest of the sheet.
create function public.list_seats(p_campaign uuid)
returns table (
  id uuid,
  controller text,
  "position" int,
  user_id uuid,
  display_name text,
  character_id uuid,
  character_name text,
  is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_campaign_member(p_campaign) then
    raise exception 'only the members of a table list its seats' using errcode = '42501';
  end if;
  return query
  select
    s.id,
    s.controller,
    s.position,
    s.user_id,
    p.display_name,
    s.character_id,
    case when jsonb_typeof(ch.data -> 'name') = 'string' then ch.data ->> 'name' end,
    coalesce(s.user_id = (select auth.uid()), false)
  from public.campaign_seats s
  left join public.profiles p on p.id = s.user_id
  left join public.characters ch on ch.id = s.character_id
  where s.campaign_id = p_campaign
  order by s.position;
end;
$$;

-- The caller's own seats, for the export of their data: no one else's.
create function public.export_seats()
returns table (
  campaign_id uuid,
  controller text,
  "position" int,
  character_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.campaign_id, s.controller, s.position, s.character_id
  from public.campaign_seats s
  where s.user_id = (select auth.uid())
  order by s.campaign_id, s.position;
$$;

revoke execute on function
  public.add_seat(uuid, text),
  public.remove_seat(uuid),
  public.create_invite(uuid),
  public.accept_invite(text),
  public.set_seat_character(uuid, uuid),
  public.leave_seat(uuid),
  public.release_seat(uuid),
  public.list_seats(uuid),
  public.export_seats()
  from public, anon;
grant execute on function
  public.add_seat(uuid, text),
  public.remove_seat(uuid),
  public.create_invite(uuid),
  public.accept_invite(text),
  public.set_seat_character(uuid, uuid),
  public.leave_seat(uuid),
  public.release_seat(uuid),
  public.list_seats(uuid),
  public.export_seats()
  to authenticated;
