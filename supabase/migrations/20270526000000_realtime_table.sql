-- The table in real time (F0). Supabase Realtime sends the whole row of a published table to whoever
-- may read it, whatever columns the publication names, so the tables of the game (a board with its map,
-- a narration, a roll) are never published. A small table of notices is: "something of this kind
-- changed at this table, at this version". It is kept by triggers, one row for each thing that can
-- change (a board has its own, which goes with it), so it grows with the boards and no more, and it
-- holds no secret and no text. Realtime broadcasts a delete without looking at the policies or the
-- filter, so the key of a row is a number that says nothing, and the clients listen to inserts and
-- updates only.
--
-- The client trusts a notice only as a hint, and then asks for its own view, which the `board`
-- function and the policies of every table filter by person. Nothing else is published: board_secrets,
-- token_secrets, roll_secrets, tokens, fog and the proposals of the gm stay out of Realtime.

create table public.table_notices (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- 'board' (one of its boards moved), 'boards' (the list of boards or the active one changed),
  -- 'rolls', 'seats' or 'narrations'.
  kind text not null check (kind in ('board', 'boards', 'rolls', 'seats', 'narrations')),
  -- The board for 'board', the campaign itself for the rest.
  subject uuid not null,
  -- The version of the board for 'board', a count of changes for the rest.
  version bigint not null check (version >= 1),
  unique (campaign_id, kind, subject)
);

alter table public.table_notices enable row level security;
revoke all on public.table_notices from public, anon, authenticated;
grant select on public.table_notices to authenticated;

-- A member hears what the table does. A board the gm is still preparing is not heard of until it is the
-- active one, as the policy of boards itself says.
create policy table_notices_select_member on public.table_notices
  for select to authenticated
  using (
    campaign_id in (select public.my_campaign_ids())
    and (
      kind <> 'board'
      or public.is_campaign_gm(campaign_id)
      or subject in (select c.active_board_id from public.campaigns c where c.id = campaign_id)
    )
  );

-- Only the triggers below write, as the owner. A campaign that is being deleted gets no notice, and
-- a thing that changes many times in one transaction (the tokens of a whole room) is told once: the
-- first time marks it in a setting that lasts as long as the transaction does.
create function public.table_notice(p_campaign uuid, p_kind text, p_subject uuid, p_version bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  marked text := 'bedian.noticed.' || p_kind || '_' || replace(p_subject::text, '-', '');
begin
  if p_campaign is null or not exists (select 1 from public.campaigns where id = p_campaign) then
    return;
  end if;
  if coalesce(current_setting(marked, true), '') = '1' then
    return;
  end if;
  perform set_config(marked, '1', true);
  insert into public.table_notices as n (campaign_id, kind, subject, version)
  values (p_campaign, p_kind, p_subject, p_version)
  on conflict (campaign_id, kind, subject)
  do update set version = case when n.kind = 'board' then excluded.version else n.version + 1 end;
end;
$$;

revoke execute on function public.table_notice(uuid, text, uuid, bigint) from public, anon, authenticated;

-- A change of a token, a door or the map moves the version of the board. The trigger waits for the end
-- of the transaction, so the notice carries the version the board ends at, and says it once.
-- A board that is new says nothing of the list: it is not one the players hear of, and whoever hears a
-- notice of a board they do not know reads the list again.
create function public.table_notice_board()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_version int;
begin
  select b.version into current_version from public.boards b where b.id = new.id;
  if found then
    perform public.table_notice(new.campaign_id, 'board', new.id, current_version);
  end if;
  return null;
end;
$$;

-- A board that is deleted takes its notice with it, and the list of boards changes.
create function public.table_notice_board_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.table_notices
    where campaign_id = old.campaign_id and kind = 'board' and subject = old.id;
  perform public.table_notice(old.campaign_id, 'boards', old.campaign_id, 1);
  return null;
end;
$$;

-- The gm makes another board the active one, or the active one is deleted.
create function public.table_notice_active_board()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.table_notice(new.id, 'boards', new.id, 1);
  return null;
end;
$$;

create function public.table_notice_rolls()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.table_notice(new.campaign_id, 'rolls', new.campaign_id, 1);
  return null;
end;
$$;

create function public.table_notice_narrations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.table_notice(new.campaign_id, 'narrations', new.campaign_id, 1);
  return null;
end;
$$;

create function public.table_notice_seats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid := coalesce(new.campaign_id, old.campaign_id);
begin
  perform public.table_notice(campaign, 'seats', campaign, 1);
  return null;
end;
$$;

-- A casting has no campaign of its own: its seat has. A seat that is going away has none to tell.
create function public.table_notice_castings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
begin
  select s.campaign_id into campaign
    from public.campaign_seats s where s.id = coalesce(new.seat_id, old.seat_id);
  perform public.table_notice(campaign, 'seats', campaign, 1);
  return null;
end;
$$;

revoke execute on function
  public.table_notice_board(), public.table_notice_board_gone(), public.table_notice_active_board(), public.table_notice_rolls(),
  public.table_notice_narrations(), public.table_notice_seats(), public.table_notice_castings()
  from public, anon, authenticated;

create constraint trigger table_notice_board
  after insert or update on public.boards
  deferrable initially deferred
  for each row execute function public.table_notice_board();
create trigger table_notice_board_gone
  after delete on public.boards
  for each row execute function public.table_notice_board_gone();
create trigger table_notice_active_board
  after update of active_board_id on public.campaigns
  for each row when (old.active_board_id is distinct from new.active_board_id)
  execute function public.table_notice_active_board();
create trigger table_notice_rolls
  after insert or update on public.rolls
  for each row execute function public.table_notice_rolls();
create trigger table_notice_narrations
  after insert or update on public.table_narrations
  for each row execute function public.table_notice_narrations();
create trigger table_notice_seats
  after insert or update or delete on public.campaign_seats
  for each row execute function public.table_notice_seats();
create trigger table_notice_castings
  after insert or update or delete on public.seat_characters
  for each row execute function public.table_notice_castings();

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end
$$;

alter publication supabase_realtime add table public.table_notices;
