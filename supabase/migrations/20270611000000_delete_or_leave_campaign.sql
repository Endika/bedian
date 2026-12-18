-- Whoever created a table can delete it, and it goes for everyone: every board, token, seat,
-- invitation, roll and message hangs from the campaign by `on delete cascade`. A player cannot
-- delete the table, only leave it: it goes on for the rest, and coming back takes a new invitation.
-- The images are not touched here: a sweep of the ones nothing uses any more takes them later.

create function public.delete_campaign(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.campaigns
    where id = p_campaign and owner_id = (select auth.uid())
  ) then
    raise exception 'only the person who made a table deletes it' using errcode = '42501';
  end if;
  delete from public.campaigns where id = p_campaign;
end;
$$;

-- Whoever stops being a player of a table, because they leave it, are released from their seat or
-- their seat is removed, no longer owns the tokens they had on its boards. The tokens stay where
-- they are and pass to the game master, as when an account is deleted: one with no owner is moved
-- by the game master only. Their characters stay theirs.
create or replace function public.drop_seat_member(p_campaign uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign and user_id = p_user and role <> 'gm'
  ) then
    update public.tokens set owner_id = null
    where owner_id = p_user
      and board_id in (select id from public.boards where campaign_id = p_campaign);
    delete from public.campaign_members where campaign_id = p_campaign and user_id = p_user;
  end if;
end;
$$;

-- The seat is freed, its cast goes with the person (as in `leave_seat`) and the membership ends.
create function public.leave_campaign(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  seat public.campaign_seats;
begin
  if not exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign and user_id = uid and role = 'player'
  ) then
    raise exception 'only a player leaves a table, the one who made it deletes it' using errcode = '42501';
  end if;
  select * into seat from public.campaign_seats
  where campaign_id = p_campaign and user_id = uid for update;
  if found then
    perform public.leave_seat(seat.id);
  end if;
  perform public.drop_seat_member(p_campaign, uid);
end;
$$;

revoke execute on function public.delete_campaign(uuid), public.leave_campaign(uuid) from public, anon;
grant execute on function public.delete_campaign(uuid), public.leave_campaign(uuid) to authenticated;
