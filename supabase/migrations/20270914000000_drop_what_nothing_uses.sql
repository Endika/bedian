-- Narrations go to `game_events` since 20270607000000, and nobody asks whether a proposal waits.
drop function public.export_table_narrations();
drop table public.table_narrations;
drop function public.table_notice_narrations();
delete from public.table_notices where kind = 'narrations';
alter table public.table_notices drop constraint table_notices_kind_check;
alter table public.table_notices add constraint table_notices_kind_check check (
  kind in ('board', 'boards', 'rolls', 'seats', 'events', 'turn', 'combat', 'sessions', 'days')
);

drop function public.gm_proposal_waiting(uuid);
-- The one that also writes the conditions and the exhaustion stays.
drop function public.board_apply_patch(
  uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int
);

-- `boards_campaign_source_map_idx` starts with the same column.
drop index public.boards_campaign_id_idx;

-- Deleting a campaign, a board or an account looks for these.
create index ai_calls_campaign_idx on public.ai_calls (campaign_id);
create index campaign_invites_created_by_idx on public.campaign_invites (created_by);
create index gm_proposals_board_idx on public.gm_proposals (board_id);
create index gm_proposals_requested_by_idx on public.gm_proposals (requested_by);
