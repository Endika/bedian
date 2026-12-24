-- At a table the AI runs nobody has to remember to open the next session: talking again opens it.

-- Opens the session that follows the last one, with its line in the record. Whoever calls it holds the lock of the record and
-- has seen that none is open.
create function public.open_next_session(p_campaign uuid, p_actor_kind text, p_actor_user uuid)
returns public.game_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_ public.game_sessions;
  next_number int;
  line jsonb;
begin
  select coalesce(max(s.number), 0) + 1 into next_number
  from public.game_sessions s where s.campaign_id = p_campaign;
  line := public.append_game_event(
    p_campaign, p_actor_kind, p_actor_user, null, 'session', 'all', null,
    jsonb_build_object('step', 'start', 'number', next_number), null
  );
  insert into public.game_sessions (campaign_id, number, from_seq)
  values (p_campaign, next_number, (line ->> 'seq')::bigint)
  returning * into open_;
  return open_;
end;
$$;
revoke execute on function public.open_next_session(uuid, text, uuid) from public, anon, authenticated, service_role;

create or replace function public.session_start(p_campaign uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  open_ public.game_sessions;
begin
  if caller is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table runs its sessions' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  select * into open_ from public.game_sessions s where s.campaign_id = p_campaign and s.ended_at is null;
  if found then
    return jsonb_build_object('changed', false, 'session', public.game_session_json(open_));
  end if;
  return jsonb_build_object(
    'changed', true,
    'session', public.game_session_json(public.open_next_session(p_campaign, 'person', caller))
  );
end;
$$;

-- For the server, as somebody plays on: opens the next session of a table the AI runs, and says whether it did. It does
-- nothing before the first one, which begins with the adventure, nor once the adventure has ended, nor in the hour after a
-- session closes, when what is said is a goodbye.
create function public.session_resume(p_campaign uuid)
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
revoke execute on function public.session_resume(uuid) from public, anon, authenticated;
grant execute on function public.session_resume(uuid) to service_role;
