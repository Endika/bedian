-- The summaries of a closed session (F7). The server writes two of them from the record of the session, one
-- for the group (only from what the group saw) and one for the game master (from everything), and the game
-- master can correct both. This migration holds what the two need: a lease on the work, the lines of the
-- record for each reader, the place to store the result and the way to write it by hand.
--
-- `summary_state` gains `empty` (a session in which nothing was said: no call to a model is made for it)
-- and the table gains the columns of the work. The lease columns have no grant, as `summary_gm` has none.

alter table public.game_sessions drop constraint game_sessions_summary_state_check;
alter table public.game_sessions add constraint game_sessions_summary_state_check
  check (summary_state in ('none', 'pending', 'ready', 'failed', 'empty'));

alter table public.game_sessions
  -- Why the last try failed, as a short fixed code; only while it is `failed`.
  add column summary_error text,
  -- A summary the game master wrote or corrected is theirs: the server never writes over it.
  add column summary_by_hand boolean not null default false,
  add column summary_lease_id uuid,
  add column summary_lease_until timestamptz,
  add constraint game_sessions_summary_error_check
    check (summary_error is null or (
      summary_state = 'failed'
      and summary_error in ('out_of_budget', 'unavailable', 'timeout', 'invalid_reply', 'not_configured', 'too_long')
    )),
  add constraint game_sessions_summary_lease_check
    check ((summary_lease_id is null) = (summary_lease_until is null));

grant select (summary_error, summary_by_hand) on public.game_sessions to authenticated;

-- A session as the functions answer with it: never `summary_gm`, nor the lease.
create or replace function public.game_session_json(p_session public.game_sessions)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_session.id, 'campaign_id', p_session.campaign_id, 'number', p_session.number,
    'started_at', p_session.started_at, 'ended_at', p_session.ended_at, 'from_seq', p_session.from_seq,
    'to_seq', p_session.to_seq, 'summary', p_session.summary, 'summary_state', p_session.summary_state,
    'summary_error', p_session.summary_error, 'summary_by_hand', p_session.summary_by_hand
  );
$$;

-- Takes the work of writing the summaries of a closed session, for `p_lease_seconds`. Answers `{status}`:
-- `claimed` (with `lease_id`, `number`, `from_seq` and `to_seq`: the caller must finish or fail it with that
-- lease), `busy` (somebody else holds a lease that has not run out), `by_hand` (a person wrote it: never
-- the model), `settled` (written, empty, or failed and `p_retry` is not set: a failed one is tried again
-- only when someone asks), `open` (still going on) or `missing`. It locks the row, so two calls at once
-- give one `claimed`. A summary that is `pending` whose lease ran out (the server died) is taken again.
create function public.claim_session_summary(p_campaign uuid, p_number int, p_lease_seconds int, p_retry boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  held public.game_sessions;
  lease uuid := gen_random_uuid();
begin
  if p_lease_seconds is null or p_lease_seconds not between 1 and 600 then
    raise exception 'a lease lasts from 1 second to 10 minutes' using errcode = '22023';
  end if;
  select * into held from public.game_sessions s
  where s.campaign_id = p_campaign and s.number = p_number
  for update;
  if not found then
    return jsonb_build_object('status', 'missing');
  end if;
  if held.ended_at is null then
    return jsonb_build_object('status', 'open');
  end if;
  if held.summary_by_hand then
    return jsonb_build_object('status', 'by_hand');
  end if;
  if held.summary_state in ('ready', 'empty') or (held.summary_state = 'failed' and not coalesce(p_retry, false)) then
    return jsonb_build_object('status', 'settled');
  end if;
  if held.summary_lease_until is not null and held.summary_lease_until > now() then
    return jsonb_build_object('status', 'busy');
  end if;
  update public.game_sessions s set
    summary_state = 'pending', summary_error = null,
    summary_lease_id = lease, summary_lease_until = now() + make_interval(secs => p_lease_seconds)
  where s.id = held.id;
  return jsonb_build_object(
    'status', 'claimed', 'lease_id', lease, 'number', held.number,
    'from_seq', held.from_seq, 'to_seq', held.to_seq
  );
end;
$$;

-- The lines of a session for one reader, in order: `group` is given only what is for everyone, `gm` all of
-- it. Each line carries who said it as the name of their character (the principal character of their seat,
-- never the name of an account) and whether that person runs the table, so that the caller can name a
-- game master who plays no character. The service role alone asks.
create function public.session_summary_lines(p_campaign uuid, p_from bigint, p_to bigint, p_reader text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_reader not in ('group', 'gm') then
    raise exception 'the reader is the group or the game master' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'seq', e.seq, 'actor_kind', e.actor_kind, 'actor_user_id', e.actor_user_id,
        'actor_seat_id', e.actor_seat_id, 'kind', e.kind, 'visibility', e.visibility, 'body', e.body,
        'created_at', e.created_at,
        'author', (
          select c.data ->> 'name'
          from public.campaign_seats s
          join public.seat_characters sc on sc.seat_id = s.id and sc.principal
          join public.characters c on c.id = sc.character_id
          where s.campaign_id = e.campaign_id
            and (s.id = e.actor_seat_id or (e.actor_user_id is not null and s.user_id = e.actor_user_id))
          limit 1
        ),
        'author_runs_table', exists (
          select 1 from public.campaign_members m
          where m.campaign_id = e.campaign_id and m.user_id = e.actor_user_id and m.role = 'gm'
        )
      )
      order by e.seq
    )
    from public.game_events e
    where e.campaign_id = p_campaign and e.seq between p_from and p_to
      and (p_reader = 'gm' or e.visibility = 'all')
  ), '[]'::jsonb);
end;
$$;

-- Stores what the server wrote, if `p_lease` is still the one held and nobody wrote it by hand meanwhile.
-- Both texts null mean there was nothing to say (`empty`). Answers the new state, or null when the lease is lost.
create function public.finish_session_summary(
  p_campaign uuid, p_number int, p_lease uuid, p_summary text, p_summary_gm text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  state_ text;
begin
  update public.game_sessions s set
    summary = p_summary, summary_gm = p_summary_gm,
    summary_state = case when p_summary is null and p_summary_gm is null then 'empty' else 'ready' end,
    summary_error = null, summary_lease_id = null, summary_lease_until = null
  where s.campaign_id = p_campaign and s.number = p_number
    and s.summary_lease_id = p_lease and not s.summary_by_hand
  returning s.summary_state into state_;
  return state_;
end;
$$;

-- Gives up the lease with the reason, as a short fixed code. Answers `failed`, or null when the lease is lost.
create function public.fail_session_summary(p_campaign uuid, p_number int, p_lease uuid, p_error text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  state_ text;
begin
  if p_error is null
    or p_error not in ('out_of_budget', 'unavailable', 'timeout', 'invalid_reply', 'not_configured', 'too_long') then
    raise exception 'unknown reason' using errcode = '22023';
  end if;
  update public.game_sessions s set
    summary_state = 'failed', summary_error = p_error, summary_lease_id = null, summary_lease_until = null
  where s.campaign_id = p_campaign and s.number = p_number
    and s.summary_lease_id = p_lease and not s.summary_by_hand
  returning s.summary_state into state_;
  return state_;
end;
$$;

-- The game master writes or corrects both summaries of a closed session, at any time. Both texts are given
-- whole (a blank one is none) and at least one must say something. From then on the session is theirs: a
-- lease the server holds is lost, so what it writes later goes nowhere. Answers the session without
-- `summary_gm`.
create function public.session_summary_edit(p_campaign uuid, p_number int, p_summary text, p_summary_gm text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  held public.game_sessions;
  group_text text := nullif(pg_catalog.btrim(p_summary), '');
  gm_text text := nullif(pg_catalog.btrim(p_summary_gm), '');
begin
  if caller is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table writes its summaries' using errcode = '42501';
  end if;
  if group_text is null and gm_text is null then
    raise exception 'a summary says something' using errcode = '22023';
  end if;
  if pg_catalog.char_length(group_text) > 8000 or pg_catalog.char_length(gm_text) > 8000 then
    raise exception 'a summary has at most 8000 characters' using errcode = '22023';
  end if;
  select * into held from public.game_sessions s
  where s.campaign_id = p_campaign and s.number = p_number
  for update;
  if not found or held.ended_at is null then
    raise exception 'only a closed session has a summary' using errcode = '22023';
  end if;
  update public.game_sessions s set
    summary = group_text, summary_gm = gm_text, summary_state = 'ready', summary_by_hand = true,
    summary_error = null, summary_lease_id = null, summary_lease_until = null
  where s.id = held.id
  returning * into held;
  return public.game_session_json(held);
end;
$$;

revoke execute on function
  public.claim_session_summary(uuid, int, int, boolean),
  public.session_summary_lines(uuid, bigint, bigint, text),
  public.finish_session_summary(uuid, int, uuid, text, text),
  public.fail_session_summary(uuid, int, uuid, text),
  public.session_summary_edit(uuid, int, text, text)
  from public, anon, authenticated, service_role;
grant execute on function
  public.claim_session_summary(uuid, int, int, boolean),
  public.session_summary_lines(uuid, bigint, bigint, text),
  public.finish_session_summary(uuid, int, uuid, text, text),
  public.fail_session_summary(uuid, int, uuid, text)
  to service_role;
grant execute on function public.session_summary_edit(uuid, int, text, text) to authenticated;
