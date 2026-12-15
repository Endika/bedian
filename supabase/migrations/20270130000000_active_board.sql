-- The board a campaign plays on (E3.6). The game master decides which board the group sees: a door
-- or a staircase leads to another map, and the game master loads it. Only the `board` function writes
-- the column (the action `activate`); nobody writes it straight through the REST API.

-- A board is also known by the campaign it belongs to, so that a foreign key can name both.
alter table public.boards add constraint boards_campaign_id_id_key unique (campaign_id, id);

-- The active board must be a board of this very campaign: the key joins the campaign's own id to the
-- board's campaign. Without an active board the key is not checked, and deleting the active board
-- takes only that column back to null, never the campaign's id.
alter table public.campaigns add column active_board_id uuid;
alter table public.campaigns add constraint campaigns_active_board_fkey
  foreign key (id, active_board_id) references public.boards (campaign_id, id)
  on delete set null (active_board_id);

-- Tables that already had boards keep playing on the oldest one until the game master picks another.
update public.campaigns c
  set active_board_id = (
    select b.id from public.boards b where b.campaign_id = c.id order by b.created_at, b.id limit 1
  );

-- Players read only the active board. A board the game master is still preparing (its layout, its
-- name and the tokens of the party and the scenery on it) must not be readable through the REST API
-- before they bring the group there. The game master reads every board of their campaigns. The
-- policies of the tokens and of the fog look boards up through this one, so they follow.
drop policy boards_select_member on public.boards;
create policy boards_select on public.boards
  for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or id in (
      select c.active_board_id from public.campaigns c
      where c.id = campaign_id and c.id in (select public.my_campaign_ids())
    )
  );

create function public.board_activate(p_board_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.campaigns c set active_board_id = p_board_id
    from public.boards b
    where b.id = p_board_id and c.id = b.campaign_id;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.board_activate(uuid) from public, anon, authenticated;
grant execute on function public.board_activate(uuid) to service_role;
