-- Solo play: the gm of a table may sit at a free person seat of their own table and play there while
-- the AI runs the game, with no invitation. Leaving it, releasing it and casting it work as for any
-- other person: the gm keeps running the table because `drop_seat_member` never drops a gm.

create function public.take_seat(p_seat uuid)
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
  if not found or uid is null or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table sits at its seats' using errcode = '42501';
  end if;
  if seat.controller <> 'player' or seat.user_id is not null
    or exists (
      select 1 from public.campaign_seats
      where campaign_id = seat.campaign_id and user_id = uid
    )
  then
    raise exception 'only a free player seat takes the gm, once' using errcode = '22023';
  end if;
  delete from public.campaign_invites where seat_id = p_seat and used_at is null;
  update public.campaign_seats set user_id = uid where id = p_seat;
exception
  when unique_violation then
    raise exception 'only a free player seat takes the gm, once' using errcode = '22023';
end;
$$;

revoke execute on function public.take_seat(uuid) from public, anon;
grant execute on function public.take_seat(uuid) to authenticated;

-- The gm opening an invitation to their own table is told so, instead of the answer every other
-- refusal gets; only after the invitation itself checked out, so a token still cannot be probed.
create or replace function public.accept_invite(p_token text)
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
  if public.is_campaign_gm(seat.campaign_id) then
    raise exception 'own_campaign' using errcode = 'BD001';
  end if;
  if seat.controller <> 'player' or seat.user_id is not null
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
