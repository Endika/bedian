-- A new line of the record of a table is a notice too (F2), so that a bubble over a token and the
-- chat reach every screen at once instead of at the next look. Like the others it says only that
-- something of this kind changed: the text stays in `game_events`, which is not published, and each
-- person reads what its policy lets them read.

alter table public.table_notices drop constraint table_notices_kind_check;
alter table public.table_notices add constraint table_notices_kind_check
  check (kind in ('board', 'boards', 'rolls', 'seats', 'narrations', 'events'));

create function public.table_notice_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.table_notice(new.campaign_id, 'events', new.campaign_id, 1);
  return null;
end;
$$;

revoke execute on function public.table_notice_events() from public, anon, authenticated;

create trigger table_notice_events
  after insert on public.game_events
  for each row execute function public.table_notice_events();
