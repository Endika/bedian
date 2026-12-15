-- Casting (E2.4). Only the gm of a table decides which characters play each seat: several per
-- seat (the main one, a spare, a pet, a mount...), exactly one of them the principal. The person in
-- a seat no longer picks. Nobody writes the assignments directly: every change goes through a
-- function that checks the role first. The sheet stays its owner's; only the assignment is the table's.

create table public.seat_characters (
  seat_id uuid not null references public.campaign_seats (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  principal boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (seat_id, character_id)
);

create unique index seat_characters_one_principal on public.seat_characters (seat_id)
  where principal;
create index seat_characters_character_id_idx on public.seat_characters (character_id);

insert into public.seat_characters (seat_id, character_id, principal)
select id, character_id, true from public.campaign_seats where character_id is not null;

drop trigger campaign_seats_clear_character_when_freed on public.campaign_seats;
drop function public.campaign_seats_clear_character();
drop function public.set_seat_character(uuid, uuid);
drop function public.list_seats(uuid);
drop function public.export_seats();

-- campaign_seats.character_id stays for now, unread and unwritten: the web deployed before this
-- migration still selects it, and a later migration drops it once the new web has been out a while.

alter table public.seat_characters enable row level security;
revoke all on public.seat_characters from public, anon, authenticated;
grant select on public.seat_characters to authenticated;

create policy seat_characters_select_member on public.seat_characters
  for select to authenticated
  using (
    seat_id in (
      select s.id from public.campaign_seats s
      where s.campaign_id in (select public.my_campaign_ids())
    )
  );

-- A seat that loses its person (they leave, are released, or delete their account) loses the
-- assignments too: they were that person's characters.
create function public.campaign_seats_clear_characters()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.seat_characters where seat_id = new.id;
  return null;
end;
$$;

create trigger campaign_seats_clear_characters_when_freed
  after update of user_id on public.campaign_seats
  for each row when (old.user_id is not null and new.user_id is distinct from old.user_id)
  execute function public.campaign_seats_clear_characters();

create or replace function public.leave_seat(p_seat uuid)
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
  update public.campaign_seats set user_id = null where id = p_seat;
  perform public.drop_seat_member(seat.campaign_id, uid);
end;
$$;

create or replace function public.release_seat(p_seat uuid)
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
  update public.campaign_seats set user_id = null where id = p_seat;
  if seat.user_id is not null then
    perform public.drop_seat_member(seat.campaign_id, seat.user_id);
  end if;
end;
$$;

-- The characters a seat can be cast with are the sheets of the person in it, or the gm's own for
-- an AI seat, from the table's ruleset. The first one cast becomes the principal. A sheet plays
-- in one seat of a table at most.
create function public.assign_seat_character(p_seat uuid, p_character uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  seat public.campaign_seats;
  sheet public.characters;
  player uuid;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table casts its seats' using errcode = '42501';
  end if;
  player := case when seat.controller = 'ai' then (select auth.uid()) else seat.user_id end;
  select * into sheet from public.characters where id = p_character;
  if player is null or not found or sheet.owner_id <> player then
    raise exception 'not a character of the person in the seat' using errcode = '42501';
  end if;
  if sheet.profile_id <> (select c.profile_id from public.campaigns c where c.id = seat.campaign_id)
  then
    raise exception 'the character belongs to another ruleset' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || seat.campaign_id::text, 0));
  if exists (
    select 1 from public.seat_characters sc
    join public.campaign_seats s on s.id = sc.seat_id
    where s.campaign_id = seat.campaign_id and sc.character_id = p_character and sc.seat_id <> p_seat
  ) then
    raise exception 'the character already plays in another seat' using errcode = '22023';
  end if;
  insert into public.seat_characters (seat_id, character_id, principal)
  values (p_seat, p_character, not exists (select 1 from public.seat_characters where seat_id = p_seat))
  on conflict do nothing;
end;
$$;

-- When the principal goes, the one cast longest takes over, so a cast seat always has one.
create function public.unassign_seat_character(p_seat uuid, p_character uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  seat public.campaign_seats;
  was_principal boolean;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table casts its seats' using errcode = '42501';
  end if;
  delete from public.seat_characters where seat_id = p_seat and character_id = p_character
  returning principal into was_principal;
  if was_principal then
    update public.seat_characters set principal = true
    where seat_id = p_seat
      and character_id = (
        select character_id from public.seat_characters
        where seat_id = p_seat order by created_at, character_id limit 1
      );
  end if;
end;
$$;

create function public.set_principal_character(p_seat uuid, p_character uuid)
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
    raise exception 'only the gm of a table casts its seats' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.seat_characters where seat_id = p_seat and character_id = p_character
  ) then
    raise exception 'the character does not play in this seat' using errcode = '22023';
  end if;
  update public.seat_characters set principal = false where seat_id = p_seat and principal;
  update public.seat_characters set principal = true
  where seat_id = p_seat and character_id = p_character;
end;
$$;

-- What the gm may cast each seat with: the names of other people's sheets, never the sheets. It
-- answers nobody but the gm of the table, and only about the people sitting at it.
create function public.list_castable_characters(p_campaign uuid)
returns table (seat_id uuid, character_id uuid, character_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table lists who can be cast' using errcode = '42501';
  end if;
  return query
  select
    s.id,
    ch.id,
    case when jsonb_typeof(ch.data -> 'name') = 'string' then ch.data ->> 'name' end
  from public.campaign_seats s
  join public.campaigns c on c.id = s.campaign_id
  join public.characters ch
    on ch.owner_id = case when s.controller = 'ai' then (select auth.uid()) else s.user_id end
    and ch.profile_id = c.profile_id
  where s.campaign_id = p_campaign
  order by s.position, ch.created_at, ch.id;
end;
$$;

-- Members cannot read each other's profiles or characters, so this is how a table learns who sits
-- where and who they play: the display name and the characters' names, never an email or the rest
-- of a sheet. The principal comes first. `character_id` and `character_name` are the principal's, for
-- the web that still reads one character per seat.
create function public.list_seats(p_campaign uuid)
returns table (
  id uuid,
  controller text,
  "position" int,
  user_id uuid,
  display_name text,
  characters jsonb,
  is_me boolean,
  character_id uuid,
  character_name text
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
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', sc.character_id,
            'name', case when jsonb_typeof(ch.data -> 'name') = 'string' then ch.data ->> 'name' end,
            'principal', sc.principal
          )
          order by sc.principal desc, sc.created_at, sc.character_id
        )
        from public.seat_characters sc
        join public.characters ch on ch.id = sc.character_id
        where sc.seat_id = s.id
      ),
      '[]'::jsonb
    ),
    coalesce(s.user_id = (select auth.uid()), false),
    pc.character_id,
    case when jsonb_typeof(pc.data -> 'name') = 'string' then pc.data ->> 'name' end
  from public.campaign_seats s
  left join public.profiles p on p.id = s.user_id
  left join lateral (
    select sc.character_id, ch.data
    from public.seat_characters sc
    join public.characters ch on ch.id = sc.character_id
    where sc.seat_id = s.id and sc.principal
  ) pc on true
  where s.campaign_id = p_campaign
  order by s.position;
end;
$$;

-- The caller's own seats and the characters cast in them, for the export of their data.
create function public.export_seats()
returns table (
  campaign_id uuid,
  controller text,
  "position" int,
  characters jsonb,
  character_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.campaign_id,
    s.controller,
    s.position,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('id', sc.character_id, 'principal', sc.principal)
          order by sc.principal desc, sc.created_at, sc.character_id
        )
        from public.seat_characters sc
        where sc.seat_id = s.id
      ),
      '[]'::jsonb
    ),
    (select sc.character_id from public.seat_characters sc where sc.seat_id = s.id and sc.principal)
  from public.campaign_seats s
  where s.user_id = (select auth.uid())
  order by s.campaign_id, s.position;
$$;

-- The companion of the AI goes into its seat's cast as the principal; a free AI seat is one with
-- nobody cast.
create or replace function public.add_ai_companion(
  p_campaign uuid,
  p_character uuid,
  p_schema_version int,
  p_data jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  profile text;
  seat uuid;
begin
  if uid is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table adds companions' using errcode = '42501';
  end if;
  if p_character is null or p_schema_version is distinct from 1
    or jsonb_typeof(p_data) is distinct from 'object'
    or jsonb_typeof(p_data -> 'name') is distinct from 'string'
  then
    raise exception 'not a character' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || p_campaign::text, 0));
  if (
    select count(*) from public.campaign_seats s
    where s.campaign_id = p_campaign and s.controller = 'ai'
      and exists (select 1 from public.seat_characters sc where sc.seat_id = s.id)
  ) >= 3 then
    raise exception 'a table has at most three AI companions' using errcode = '54000';
  end if;
  select c.profile_id into profile from public.campaigns c where c.id = p_campaign;
  select s.id into seat from public.campaign_seats s
  where s.campaign_id = p_campaign and s.controller = 'ai'
    and not exists (select 1 from public.seat_characters sc where sc.seat_id = s.id)
  order by s."position"
  limit 1
  for update;
  if seat is null then
    insert into public.campaign_seats (campaign_id, controller, position)
    values (
      p_campaign,
      'ai',
      coalesce((select max(s.position) from public.campaign_seats s where s.campaign_id = p_campaign), 0) + 1
    )
    returning id into seat;
  end if;
  insert into public.characters (id, owner_id, profile_id, schema_version, data)
  values (p_character, uid, profile, p_schema_version, p_data);
  insert into public.seat_characters (seat_id, character_id, principal)
  values (seat, p_character, true);
  return seat;
end;
$$;

revoke execute on function
  public.assign_seat_character(uuid, uuid),
  public.unassign_seat_character(uuid, uuid),
  public.set_principal_character(uuid, uuid),
  public.list_castable_characters(uuid),
  public.list_seats(uuid),
  public.export_seats()
  from public, anon;
grant execute on function
  public.assign_seat_character(uuid, uuid),
  public.unassign_seat_character(uuid, uuid),
  public.set_principal_character(uuid, uuid),
  public.list_castable_characters(uuid),
  public.list_seats(uuid),
  public.export_seats()
  to authenticated;
