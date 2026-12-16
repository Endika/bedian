-- The person in a seat may change their character whenever they like: the new sheet becomes the
-- principal and the old one stops playing the seat, all in one step. Secondary characters the gm
-- cast stay, since they are the same person's sheets; one that is picked becomes the principal.
create or replace function public.pick_seat_character(p_seat uuid, p_character uuid)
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
  delete from public.seat_characters
  where seat_id = p_seat and principal and character_id <> p_character;
  perform public.cast_seat_character(seat, uid, p_character);
  update public.seat_characters set principal = false
  where seat_id = p_seat and principal and character_id <> p_character;
  update public.seat_characters set principal = true
  where seat_id = p_seat and character_id = p_character;
end;
$$;
