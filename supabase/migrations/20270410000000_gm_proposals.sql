-- Copilot tables (E8). With a human game master and the AI as a copilot, a turn of the AI is not
-- shown to the table: it is kept here as a proposal that only the gm reads, and the gm approves it
-- (possibly corrected), which publishes its narration, or discards it.

create table public.gm_proposals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  -- What the gm said or did to prompt the turn.
  input text check (input is null or char_length(input) <= 2000),
  -- The narration blocks and the validated tool calls, as the server checked them.
  blocks jsonb not null check (jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) <= 40),
  calls jsonb not null check (jsonb_typeof(calls) = 'array' and jsonb_array_length(calls) <= 8),
  -- The names of the tokens the proposal mentions (who speaks, who moves), by id. Only those of whoever speaks reach the table.
  names jsonb not null default '{}' check (jsonb_typeof(names) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'discarded')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check ((status = 'pending') = (decided_at is null))
);

-- A table has at most one proposal waiting: a new one replaces the old.
create unique index gm_proposals_one_pending_idx on public.gm_proposals (campaign_id)
  where status = 'pending';

alter table public.gm_proposals enable row level security;
revoke all on public.gm_proposals from public, anon, authenticated;
grant select on public.gm_proposals to authenticated;

create policy gm_proposals_select_gm on public.gm_proposals
  for select to authenticated
  using (public.is_campaign_gm(campaign_id));

-- What the gm approved, as the table reads it. Only approve_gm_proposal writes it, and a row never changes.
create table public.table_narrations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  proposal_id uuid references public.gm_proposals (id) on delete set null,
  blocks jsonb not null check (
    jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) between 1 and 40
  ),
  names jsonb not null default '{}' check (jsonb_typeof(names) = 'object'),
  -- Whether the gm corrected the text before publishing it.
  edited boolean not null,
  created_at timestamptz not null default now()
);

create index table_narrations_campaign_created_idx
  on public.table_narrations (campaign_id, created_at desc);

alter table public.table_narrations enable row level security;
revoke all on public.table_narrations from public, anon, authenticated;
grant select on public.table_narrations to authenticated;

create policy table_narrations_select_member on public.table_narrations
  for select to authenticated
  using (campaign_id in (select public.my_campaign_ids()));

-- Keeps a proposal for the board of the campaign, asked for by one of its gms, and discards the one
-- that was waiting. Only the server calls it.
create function public.create_gm_proposal(
  p_campaign uuid,
  p_board uuid,
  p_user uuid,
  p_input text,
  p_blocks jsonb,
  p_calls jsonb,
  p_names jsonb
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign and user_id = p_user and role = 'gm'
  ) or not exists (
    select 1 from public.boards where id = p_board and campaign_id = p_campaign
  ) then
    raise exception 'only a gm of the campaign proposes for its boards' using errcode = '42501';
  end if;
  update public.gm_proposals
    set status = 'discarded', decided_at = now()
    where campaign_id = p_campaign and status = 'pending';
  insert into public.gm_proposals (campaign_id, board_id, requested_by, input, blocks, calls, names)
  values (p_campaign, p_board, p_user, p_input, p_blocks, p_calls, p_names)
  returning id into v_id;
  return v_id;
end;
$$;

-- Approves the proposal that is still waiting and publishes the narration the gm settled on, in one
-- step, so that it cannot be published twice. Says false for a proposal that is not waiting, of
-- another campaign or whose person is not a gm of it. Only the server calls it.
create function public.approve_gm_proposal(
  p_id uuid,
  p_user uuid,
  p_blocks jsonb,
  p_edited boolean
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_campaign uuid;
  v_names jsonb;
  v_speakers jsonb;
begin
  select campaign_id, names into v_campaign, v_names from public.gm_proposals
    where id = p_id and status = 'pending' for update;
  if not found or not exists (
    select 1 from public.campaign_members
    where campaign_id = v_campaign and user_id = p_user and role = 'gm'
  ) then
    return false;
  end if;
  if jsonb_array_length(p_blocks) > 0 then
    -- The table learns the names of whoever speaks, and of nobody else the proposal mentions: a
    -- token that only moves may be one the players have not been shown.
    select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) into v_speakers
      from jsonb_each(v_names) n
      where n.key in (select b ->> 'speakerId' from jsonb_array_elements(p_blocks) b);
    insert into public.table_narrations (campaign_id, proposal_id, blocks, names, edited)
    values (v_campaign, p_id, p_blocks, v_speakers, p_edited);
  end if;
  update public.gm_proposals set status = 'approved', decided_at = now() where id = p_id;
  return true;
end;
$$;

-- A gm throws away the proposal that is waiting. False if there is none to throw away.
create function public.discard_gm_proposal(p_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_campaign uuid;
begin
  select campaign_id into v_campaign from public.gm_proposals
    where id = p_id and status = 'pending' for update;
  if not found or not public.is_campaign_gm(v_campaign) then
    return false;
  end if;
  update public.gm_proposals set status = 'discarded', decided_at = now() where id = p_id;
  return true;
end;
$$;

-- Whether the copilot has something waiting for the gm, which is all the players learn of it.
create function public.gm_proposal_waiting(p_campaign uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_campaign in (select public.my_campaign_ids()) and exists (
    select 1 from public.gm_proposals where campaign_id = p_campaign and status = 'pending'
  );
$$;

revoke execute on function
  public.create_gm_proposal(uuid, uuid, uuid, text, jsonb, jsonb, jsonb),
  public.approve_gm_proposal(uuid, uuid, jsonb, boolean),
  public.discard_gm_proposal(uuid),
  public.gm_proposal_waiting(uuid)
  from public, anon, authenticated;
grant execute on function
  public.create_gm_proposal(uuid, uuid, uuid, text, jsonb, jsonb, jsonb),
  public.approve_gm_proposal(uuid, uuid, jsonb, boolean)
  to service_role;
grant execute on function public.discard_gm_proposal(uuid), public.gm_proposal_waiting(uuid)
  to authenticated;

comment on column public.gm_proposals.input is
  'Free text written by the gm. Deleted with the campaign, like the dossier.';
