-- The person who accepts an invitation picks their own character for the seat. The checks on the
-- sheet are the ones the gm's casting has always had, so both paths share them.

create function public.cast_seat_character(p_seat public.campaign_seats, p_player uuid, p_character uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sheet public.characters;
begin
  select * into sheet from public.characters where id = p_character;
  if p_player is null or not found or sheet.owner_id <> p_player then
    raise exception 'not a character of the person in the seat' using errcode = '42501';
  end if;
  if sheet.profile_id <> (select c.profile_id from public.campaigns c where c.id = p_seat.campaign_id)
  then
    raise exception 'the character belongs to another ruleset' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || p_seat.campaign_id::text, 0));
  if exists (
    select 1 from public.seat_characters sc
    join public.campaign_seats s on s.id = sc.seat_id
    where s.campaign_id = p_seat.campaign_id and sc.character_id = p_character and sc.seat_id <> p_seat.id
  ) then
    raise exception 'the character already plays in another seat' using errcode = '22023';
  end if;
  insert into public.seat_characters (seat_id, character_id, principal)
  values (
    p_seat.id, p_character,
    not exists (select 1 from public.seat_characters where seat_id = p_seat.id)
  )
  on conflict do nothing;
end;
$$;

revoke execute on function public.cast_seat_character(public.campaign_seats, uuid, uuid)
  from public, anon, authenticated;

create or replace function public.assign_seat_character(p_seat uuid, p_character uuid)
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
  perform public.cast_seat_character(
    seat,
    case when seat.controller = 'ai' then (select auth.uid()) else seat.user_id end,
    p_character
  );
end;
$$;

-- Whoever sits in a person seat casts one of their own sheets there, once: with a character already
-- cast the seat is the gm's to change.
create function public.pick_seat_character(p_seat uuid, p_character uuid)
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
  if not found or uid is null or seat.controller <> 'player' or seat.user_id is distinct from uid then
    raise exception 'only the person in a seat picks its character' using errcode = '42501';
  end if;
  if exists (select 1 from public.seat_characters where seat_id = p_seat) then
    raise exception 'the seat already has a character' using errcode = '22023';
  end if;
  perform public.cast_seat_character(seat, uid, p_character);
end;
$$;

revoke execute on function public.pick_seat_character(uuid, uuid) from public, anon;
grant execute on function public.pick_seat_character(uuid, uuid) to authenticated;
