-- At a table the AI runs nobody has to remember to close the session either: one in which nothing has happened for four
-- hours is over, and it is closed when somebody comes back.

-- Closes the open session of a table if its last line is that old, as of that line. Whoever calls it holds the lock of the
-- record and has seen that the AI runs the table.
create function public.close_idle_session(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_ public.game_sessions;
  last_at timestamptz;
  line jsonb;
begin
  select * into open_ from public.game_sessions s where s.campaign_id = p_campaign and s.ended_at is null;
  if not found then
    return;
  end if;
  select e.created_at into last_at
  from public.game_events e where e.campaign_id = p_campaign order by e.seq desc limit 1;
  if last_at > now() - interval '4 hours' then
    return;
  end if;
  line := public.append_game_event(
    p_campaign, 'ai_gm', null, null, 'session', 'all', null,
    jsonb_build_object('step', 'end', 'number', open_.number), null
  );
  update public.game_sessions s set
    ended_at = last_at, to_seq = (line ->> 'seq')::bigint, summary_state = 'pending'
  where s.id = open_.id;
end;
$$;
revoke execute on function public.close_idle_session(uuid) from public, anon, authenticated, service_role;

-- For whoever runs the table, as they open it: closes a session left open, and answers `{changed, session}` with the last
-- closed one when nobody has asked for its summaries yet, so that they are written once. One that was asked for is not
-- given again, even if the server died with it.
create function public.session_close_idle(p_campaign uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_ public.game_sessions;
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table runs its sessions' using errcode = '42501';
  end if;
  if exists (select 1 from public.campaigns c where c.id = p_campaign and c.gm_mode = 'ia') then
    perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
    perform public.close_idle_session(p_campaign);
    select * into last_ from public.game_sessions s
    where s.campaign_id = p_campaign and s.ended_at is not null order by s.number desc limit 1;
    if last_.summary_state = 'pending' and last_.summary_lease_until is null then
      return jsonb_build_object('changed', true, 'session', public.game_session_json(last_));
    end if;
  end if;
  return jsonb_build_object('changed', false, 'session', null);
end;
$$;
revoke execute on function public.session_close_idle(uuid) from public, anon;
grant execute on function public.session_close_idle(uuid) to authenticated;

-- As before, and a session left open is closed first, so that what is said after a long while opens the next one.
create or replace function public.session_resume(p_campaign uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.campaigns c where c.id = p_campaign and c.gm_mode = 'ia' and c.ended_at is null
  ) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  perform public.close_idle_session(p_campaign);
  if (
    select bool_and(coalesce(s.ended_at < now() - interval '1 hour', false))
    from public.game_sessions s where s.campaign_id = p_campaign
  ) is not true then
    return false;
  end if;
  perform public.open_next_session(p_campaign, 'ai_gm', null);
  return true;
end;
$$;
