-- The whole database as of 2026-12-29, in place of the 134 migrations that built it.

-- Tables are created after some of the functions that read them.
set check_function_bodies = off;

-- Supabase grants all on whatever is new: here each grant is written, and the defaults come back at the end.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;

CREATE FUNCTION public.accept_invite(p_token text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.add_ai_companion(p_campaign uuid, p_character uuid, p_schema_version integer, p_data jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  uid uuid := (select auth.uid());
  profile text;
  seat uuid;
begin
  if uid is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table adds companions' using errcode = '42501';
  end if;
  if p_character is null or p_schema_version is distinct from 1
    or jsonb_typeof(p_data) is distinct from 'object'
    or jsonb_typeof(p_data -> 'name') is distinct from 'string'
  then
    raise exception 'not a character' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || p_campaign::text, 0));
  if (
    select count(*) from public.campaign_seats s
    where s.campaign_id = p_campaign and s.controller = 'ai'
      and exists (select 1 from public.seat_characters sc where sc.seat_id = s.id)
  ) >= 3 then
    raise exception 'a table has at most three AI companions' using errcode = '54000';
  end if;
  select c.profile_id into profile from public.campaigns c where c.id = p_campaign;
  select s.id into seat from public.campaign_seats s
  where s.campaign_id = p_campaign and s.controller = 'ai'
    and not exists (select 1 from public.seat_characters sc where sc.seat_id = s.id)
  order by s."position"
  limit 1
  for update;
  if seat is null then
    insert into public.campaign_seats (campaign_id, controller, position)
    values (
      p_campaign,
      'ai',
      coalesce((select max(s.position) from public.campaign_seats s where s.campaign_id = p_campaign), 0) + 1
    )
    returning id into seat;
  end if;
  insert into public.characters (id, owner_id, profile_id, schema_version, data)
  values (p_character, uid, profile, p_schema_version, p_data);
  insert into public.seat_characters (seat_id, character_id, principal)
  values (seat, p_character, true);
  return seat;
end;
$$;

CREATE FUNCTION public.add_seat(p_campaign uuid, p_controller text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  new_id uuid;
begin
  if p_controller is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table adds seats' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || p_campaign::text, 0));
  insert into public.campaign_seats (campaign_id, controller, position)
  values (
    p_campaign,
    p_controller,
    coalesce((select max(position) from public.campaign_seats where campaign_id = p_campaign), 0) + 1
  )
  returning id into new_id;
  return new_id;
end;
$$;

CREATE FUNCTION public.ai_reserve(p_user uuid, p_campaign uuid, p_estimate bigint, p_daily_cap bigint, p_monthly_cap bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_day timestamp := date_trunc('day', now() at time zone 'utc');
  v_month timestamp := date_trunc('month', now() at time zone 'utc');
  v_id uuid;
begin
  if p_estimate < 0 or p_daily_cap < 0 or p_monthly_cap < 0 then
    raise exception 'the estimate and the caps must not be negative' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.ai_calls.reserve', 0));

  if p_estimate + (
    select coalesce(sum(c.cost_microusd), 0)
    from public.ai_calls c
    where c.user_id = p_user
      and c.created_at >= v_day at time zone 'utc'
      and c.created_at < (v_day + interval '1 day') at time zone 'utc'
  ) > p_daily_cap then
    return jsonb_build_object('refused', 'daily');
  end if;

  if p_estimate + (
    select coalesce(sum(c.cost_microusd), 0)
    from public.ai_calls c
    where c.created_at >= v_month at time zone 'utc'
      and c.created_at < (v_month + interval '1 month') at time zone 'utc'
  ) > p_monthly_cap then
    return jsonb_build_object('refused', 'monthly');
  end if;

  insert into public.ai_calls (
    user_id, campaign_id, role, model, input_tokens, output_tokens, cost_microusd, duration_ms, estimated
  ) values (
    p_user, p_campaign, 'tool', 'estimate', 0, 0, p_estimate, 0, true
  ) returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

CREATE FUNCTION public.ai_settle(p_id uuid, p_user uuid, p_model text, p_input_tokens integer, p_output_tokens integer, p_cache_read_tokens integer, p_cache_write_tokens integer, p_cost_microusd bigint, p_duration_ms integer, p_role text DEFAULT 'tool'::text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.ai_calls
  set role = p_role,
      model = p_model,
      input_tokens = p_input_tokens,
      output_tokens = p_output_tokens,
      cache_read_tokens = p_cache_read_tokens,
      cache_write_tokens = p_cache_write_tokens,
      cost_microusd = p_cost_microusd,
      duration_ms = p_duration_ms,
      estimated = false
  where id = p_id and user_id = p_user and estimated;
  return found;
end;
$$;

CREATE FUNCTION public.ai_spent(p_user uuid, p_from timestamp with time zone, p_to timestamp with time zone) RETURNS bigint
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(sum(c.cost_microusd), 0)::bigint
  from public.ai_calls c
  where (p_user is null or c.user_id = p_user)
    and c.created_at >= p_from
    and c.created_at < p_to;
$$;

CREATE FUNCTION public.append_game_event(p_campaign uuid, p_actor_kind text, p_actor_user uuid, p_actor_seat uuid, p_kind text, p_visibility text, p_audience uuid, p_body jsonb, p_request_key uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  row_ public.game_events;
  next_seq bigint;
begin
  if p_actor_kind = 'person' and not exists (
    select 1 from public.campaign_members m
    where m.campaign_id = p_campaign and m.user_id = p_actor_user
  ) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if p_actor_kind = 'companion' and not exists (
    select 1 from public.campaign_seats s where s.id = p_actor_seat and s.campaign_id = p_campaign
  ) then
    raise exception 'not a seat of this table' using errcode = '42501';
  end if;
  if p_audience is not null and not exists (
    select 1 from public.campaign_members m
    where m.campaign_id = p_campaign and m.user_id = p_audience
  ) then
    raise exception 'the addressee is not a member' using errcode = '42501';
  end if;

  if p_actor_kind = 'person' and p_kind = 'message'
    and (p_body ->> 'token_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and not exists (
    select 1 from public.tokens t
    join public.boards b on b.id = t.board_id
    where t.id = (p_body ->> 'token_id')::uuid and b.campaign_id = p_campaign and t.side = 'party'
      and (t.owner_id = p_actor_user or exists (
        select 1 from public.campaign_members m
        where m.campaign_id = p_campaign and m.user_id = p_actor_user and m.role = 'gm'
      ))
  ) then
    raise exception 'that token is not yours to speak with' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  if p_request_key is not null then
    select * into row_ from public.game_events e
    where e.campaign_id = p_campaign and e.request_key = p_request_key;
    if found then
      -- A key is the first writer's: anyone else who sends it, or another kind of event, is refused.
      if row_.actor_kind <> p_actor_kind
        or row_.actor_user_id is distinct from p_actor_user
        or row_.actor_seat_id is distinct from p_actor_seat
        or row_.kind <> p_kind
      then
        raise exception 'that key belongs to another event' using errcode = '42501';
      end if;
      return jsonb_build_object(
        'seq', row_.seq, 'actor_kind', row_.actor_kind, 'actor_user_id', row_.actor_user_id,
        'actor_seat_id', row_.actor_seat_id, 'kind', row_.kind, 'visibility', row_.visibility,
        'body', row_.body, 'created_at', row_.created_at
      );
    end if;
  end if;
  if p_kind = 'roll_revealed' then
    select * into row_ from public.game_events e
    where e.campaign_id = p_campaign and e.kind = 'roll_revealed'
      and e.body ->> 'roll_id' = p_body ->> 'roll_id';
    if found then
      return jsonb_build_object(
        'seq', row_.seq, 'actor_kind', row_.actor_kind, 'actor_user_id', row_.actor_user_id,
        'actor_seat_id', row_.actor_seat_id, 'kind', row_.kind, 'visibility', row_.visibility,
        'body', row_.body, 'created_at', row_.created_at
      );
    end if;
  end if;
  if p_actor_kind = 'person' and p_kind = 'message' and (
    select count(*) from public.game_events e
    where e.actor_user_id = p_actor_user and e.kind = 'message'
      and e.created_at > now() - interval '1 day'
  ) >= 1000 then
    raise exception 'too many messages per day' using errcode = 'BD002';
  end if;
  if p_actor_kind = 'person' and p_kind = 'message' and (
    select count(*) from public.game_events e
    where e.actor_user_id = p_actor_user and e.kind = 'message'
      and e.created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'too many messages per minute' using errcode = '53400';
  end if;

  insert into public.game_event_counters as c (campaign_id, last_seq)
  values (p_campaign, 1)
  on conflict (campaign_id) do update set last_seq = c.last_seq + 1
  returning c.last_seq into next_seq;
  if next_seq > 200000 then
    raise exception 'event limit reached' using errcode = '54000';
  end if;

  insert into public.game_events (
    campaign_id, seq, actor_kind, actor_user_id, actor_seat_id, kind, visibility, audience_user_id,
    body, request_key
  )
  values (
    p_campaign, next_seq, p_actor_kind, p_actor_user, p_actor_seat, p_kind, p_visibility, p_audience,
    p_body, p_request_key
  )
  returning * into row_;
  return jsonb_build_object(
    'seq', row_.seq, 'actor_kind', row_.actor_kind, 'actor_user_id', row_.actor_user_id,
    'actor_seat_id', row_.actor_seat_id, 'kind', row_.kind, 'visibility', row_.visibility,
    'body', row_.body, 'created_at', row_.created_at
  );
end;
$_$;

CREATE FUNCTION public.approve_gm_proposal(p_id uuid, p_user uuid, p_blocks jsonb, p_edited boolean) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_campaign uuid;
  v_names jsonb;
  v_block jsonb;
  v_state public.turn_states;
  v_combat public.combats;
begin
  select campaign_id into v_campaign from public.gm_proposals
    where id = p_id and status = 'pending';
  if not found then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || v_campaign::text, 0));
  select campaign_id, names into v_campaign, v_names from public.gm_proposals
    where id = p_id and status = 'pending' for update;
  if not found or not exists (
    select 1 from public.campaign_members
    where campaign_id = v_campaign and user_id = p_user and role = 'gm'
  ) then
    return false;
  end if;
  if exists (select 1 from public.gm_combat_proposals c where c.proposal_id = p_id) and not exists (
    select 1 from public.turn_states t
    where t.campaign_id = v_campaign and t.proposal_id = p_id and t.phase = 'gm' and t.gm_step = 'review'
  ) then
    update public.gm_proposals set status = 'discarded', decided_at = now() where id = p_id;
    return false;
  end if;
  if jsonb_array_length(p_blocks) > 0 then
    for v_block in select b from jsonb_array_elements(p_blocks) with ordinality t (b, i) order by i loop
      continue when v_block ->> 'kind' = 'speech' and not coalesce(
        (v_block ->> 'speakerId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false);
      perform public.append_game_event(
        v_campaign, 'person', p_user, null,
        v_block ->> 'kind', 'all', null,
        case v_block ->> 'kind'
          when 'speech' then jsonb_build_object(
            'token_id', v_block ->> 'speakerId',
            'name', pg_catalog.left(
              coalesce(nullif(pg_catalog.btrim(v_names ->> (v_block ->> 'speakerId')), ''), 'alguien'), 80),
            'text', v_block ->> 'text'
          )
          else jsonb_build_object('text', v_block ->> 'text')
        end,
        null
      );
    end loop;
  end if;
  update public.gm_proposals set status = 'approved', decided_at = now() where id = p_id;

  select * into v_state from public.turn_states t where t.campaign_id = v_campaign for update;
  if v_state.campaign_id is not null and v_state.proposal_id = p_id
    and v_state.phase = 'gm' and v_state.gm_step = 'review'
  then
    if v_state.combat_id is null then
      perform public.turn_enter_companions(
        v_campaign,
        coalesce(v_state.answering_upto, 0)
      );
    else
      v_combat := public.combat_lock(v_state.combat_id);
      perform public.turn_mark_answered(v_campaign);
      if public.combat_step_kind(v_state, v_combat) = 'answer' then
        perform public.combat_enter_turn(v_combat.id);
        perform public.combat_reopen_if_asked(v_campaign);
      else
        update public.combats set turn_done = true where id = v_combat.id;
        update public.turn_states set gm_step = 'ai', proposal_id = null, updated_at = now()
        where campaign_id = v_campaign;
      end if;
    end if;
  end if;
  return true;
end;
$_$;

CREATE FUNCTION public.arrives_fallen(p_campaign uuid, p_character uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.characters c
     where c.id = p_character and c.data #> '{hitPoints,current}' = to_jsonb(0)
  ) and not exists (
    select 1 from public.tokens t
      join public.boards b on b.id = t.board_id
     where b.campaign_id = p_campaign
       and t.character_id = p_character
       and (t.stable or t.death_failures > 0 or 'unconscious' = any (t.conditions))
  );
$$;

CREATE FUNCTION public.assets_check_insert() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.created_at := now();
  new.status := 'pending';
  perform pg_advisory_xact_lock(hashtextextended('assets:' || new.owner_id::text, 0));
  if (select count(*) from public.assets where owner_id = new.owner_id) >= 300 then
    raise exception 'file limit reached' using errcode = '54000';
  end if;
  if (
    select coalesce(sum(bytes), 0) from public.assets where owner_id = new.owner_id
  ) + new.bytes > 100000000 then
    raise exception 'storage limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.assets_guard_update() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  -- The only change a row ever has is the step from pending to ready.
  if old.status = 'pending' and new.status = 'ready'
    and new.id = old.id and new.owner_id = old.owner_id and new.key = old.key
    and new.kind = old.kind and new.bytes = old.bytes and new.width = old.width
    and new.height = old.height and new.created_at = old.created_at then
    return new;
  end if;
  raise exception 'an asset cannot be rewritten' using errcode = '42501';
end;
$$;

CREATE FUNCTION public.assets_unused(p_owner uuid, p_before timestamp with time zone) RETURNS TABLE(id uuid, key text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select a.id, a.key
  from public.assets a
  where a.owner_id = p_owner
    and a.status = 'ready'
    and a.created_at < p_before
    and not exists (select 1 from public.maps m where m.background_asset_id = a.id)
    and not exists (select 1 from public.boards b where b.background_asset_id = a.id)
    and not exists (select 1 from public.characters c where c.portrait_asset_id = a.id)
    and not exists (select 1 from public.homebrew_images i where i.asset_id = a.id)
  order by a.created_at, a.id;
$$;

CREATE FUNCTION public.assets_unused_among(p_owner uuid, p_ids uuid[]) RETURNS TABLE(id uuid, key text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select a.id, a.key
  from public.assets a
  where a.owner_id = p_owner
    and a.status = 'ready'
    and a.id = any (p_ids)
    and not exists (select 1 from public.maps m where m.background_asset_id = a.id)
    and not exists (select 1 from public.boards b where b.background_asset_id = a.id)
    and not exists (select 1 from public.characters c where c.portrait_asset_id = a.id)
    and not exists (select 1 from public.homebrew_images i where i.asset_id = a.id)
  order by a.created_at, a.id;
$$;

CREATE FUNCTION public.assets_visible(p_user uuid, p_ids uuid[]) RETURNS TABLE(id uuid, key text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select a.id, a.key
  from public.assets a
  where a.id = any (p_ids)
    and a.status = 'ready'
    and (
      a.owner_id = p_user
      or exists (
        select 1
        from public.boards b
        join public.campaign_members me on me.campaign_id = b.campaign_id and me.user_id = p_user
        join public.campaign_members gm
          on gm.campaign_id = b.campaign_id and gm.user_id = a.owner_id and gm.role = 'gm'
        where b.background_asset_id = a.id
      )
      or exists (
        select 1
        from public.characters c
        where c.portrait_asset_id = a.id
          and (
            c.owner_id = p_user
            or exists (
              select 1
              from public.tokens t
              join public.boards b on b.id = t.board_id
              join public.campaign_members me on me.campaign_id = b.campaign_id and me.user_id = p_user
              where t.character_id = c.id
            )
            or exists (
              select 1
              from public.seat_characters sc
              join public.campaign_seats s on s.id = sc.seat_id
              join public.campaign_members me
                on me.campaign_id = s.campaign_id and me.user_id = p_user and me.role = 'gm'
              where sc.character_id = c.id
            )
          )
      )
      or exists (
        select 1
        from public.homebrew_images i
        join public.characters c on c.id = i.character_id
        where i.asset_id = a.id
          and (
            c.owner_id = p_user
            or exists (
              select 1
              from public.seat_characters sc
              join public.campaign_seats s on s.id = sc.seat_id
              join public.campaign_members me on me.campaign_id = s.campaign_id and me.user_id = p_user
              where sc.character_id = c.id
            )
          )
      )
    );
$$;

CREATE FUNCTION public.assign_seat_character(p_seat uuid, p_character uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table casts its seats' using errcode = '42501';
  end if;
  perform public.cast_seat_character(
    seat,
    case when seat.controller = 'ai' then (select auth.uid()) else seat.user_id end,
    p_character
  );
end;
$$;

CREATE FUNCTION public.board_activate(p_board_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid;
begin
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || campaign::text, 0));
  if exists (select 1 from public.combats c where c.campaign_id = campaign) then
    raise exception 'combat_running' using errcode = '55000';
  end if;
  update public.campaigns c set active_board_id = p_board_id where c.id = campaign;
end;
$$;

CREATE FUNCTION public.board_apply_bars(p_board_id uuid, p_version integer, p_token_id uuid, p_bars jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens set bars = p_bars where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  return (select version from public.boards where id = p_board_id);
end;
$$;

CREATE FUNCTION public.board_apply_border(p_board_id uuid, p_version integer, p_token_id uuid, p_color text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens set border_color = p_color where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  return (select version from public.boards where id = p_board_id);
end;
$$;

CREATE FUNCTION public.board_apply_cover(p_board_id uuid, p_version integer, p_token_id uuid, p_label text, p_side text, p_real_label text, p_real_side text, p_explored text, p_seen uuid[], p_portrait text DEFAULT NULL::text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  if p_real_label is not null and (
    exists (select 1 from public.token_secrets s where s.token_id = p_token_id and s.copy_of is not null)
    or exists (select 1 from public.token_secrets s where s.copy_of = p_token_id)
  ) then
    raise exception 'a token with copies, or a copy, wears no disguise' using errcode = '22023';
  end if;
  update public.tokens set label = p_label, side = p_side
   where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  if p_real_label is null then
    delete from public.token_secrets where token_id = p_token_id and copy_of is null;
  else
    insert into public.token_secrets (token_id, real_label, real_side, cover_portrait)
    values (p_token_id, p_real_label, p_real_side, p_portrait)
    on conflict (token_id) do update
      set real_label = excluded.real_label, real_side = excluded.real_side,
          cover_portrait = excluded.cover_portrait;
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

CREATE FUNCTION public.board_apply_door(p_board_id uuid, p_version integer, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_explored text, p_seen uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  current_version int;
begin
  select version into current_version from public.boards where id = p_board_id for update;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  update public.boards set map_snapshot = p_snapshot, schema_version = p_schema_version where id = p_board_id;
  update public.board_secrets set data = p_secret where board_id = p_board_id;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

CREATE FUNCTION public.board_apply_effects(p_campaign uuid, p_board uuid, p_board_version integer, p_request_key uuid, p_tokens jsonb, p_sheets jsonb, p_events jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  tokens_ jsonb := coalesce(p_tokens, '[]'::jsonb);
  sheets jsonb := coalesce(p_sheets, '[]'::jsonb);
  board_version int;
begin
  if p_request_key is null or jsonb_typeof(coalesce(p_events, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_events, '[]'::jsonb)) = 0
    or jsonb_typeof(tokens_) <> 'array' or jsonb_typeof(sheets) <> 'array'
  then
    raise exception 'an effect has a key, lists and at least one line' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    return jsonb_build_object('applied', false, 'reason', 'combat_running');
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  select b.version into board_version from public.boards b
  where b.id = p_board and b.campaign_id = p_campaign for update;
  if board_version is null then
    if not exists (select 1 from public.boards b where b.id = p_board) then
      return jsonb_build_object('applied', false, 'reason', 'stale');
    end if;
    raise exception 'that is not a board of this campaign' using errcode = '22023';
  end if;
  if board_version <> p_board_version then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;
  perform public.combat_write_tokens(p_board, tokens_);
  perform public.combat_write_sheets(p_board, sheets);
  if jsonb_array_length(tokens_) > 0 then
    update public.boards set version = p_board_version + 1 where id = p_board and version <> p_board_version + 1;
    board_version := p_board_version + 1;
  end if;
  perform public.combat_append_events(p_campaign, p_events, p_request_key);
  return jsonb_build_object('applied', true, 'board_version', board_version);
end;
$$;

CREATE FUNCTION public.board_apply_fog(p_board_id uuid, p_version integer, p_explored text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  insert into public.fog (board_id, group_key, explored)
  values (p_board_id, 'party', p_explored)
  on conflict (board_id, group_key) do update
    set explored = excluded.explored, updated_at = clock_timestamp();
  update public.boards set version = p_version + 1 where id = p_board_id;
  return p_version + 1;
end;
$$;

CREATE FUNCTION public.board_apply_move(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  current_version int;
begin
  select version into current_version from public.boards where id = p_board_id for update;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  update public.tokens set x = p_x, y = p_y where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

CREATE FUNCTION public.board_apply_move(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_combat uuid, p_round integer, p_position integer, p_feet integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats := public.combat_lock(p_combat);
  new_version int;
begin
  if p_feet is null or p_feet not between 0 and 1000 then
    raise exception 'a move costs 0 to 1000 feet' using errcode = '22023';
  end if;
  if c.id is null or c.round <> p_round or c.turn_position <> p_position or c.board_id <> p_board_id then
    raise exception 'the turn has moved' using errcode = '55000';
  end if;
  if not exists (
    select 1 from public.combatants k
    where k.combat_id = c.id and k.token_id = p_token_id and k.position = c.turn_position
  ) then
    raise exception 'it is not the turn of that token' using errcode = '55000';
  end if;
  new_version := public.board_apply_move(p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen);
  update public.combatants set moved_feet = moved_feet + p_feet where combat_id = c.id and token_id = p_token_id;
  update public.combats set version = version + 1 where id = c.id;
  return new_version;
end;
$$;

CREATE FUNCTION public.board_apply_notice_dc(p_board_id uuid, p_version integer, p_token_id uuid, p_dc integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens set notice_dc = p_dc where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  delete from public.board_secret_marks where board_id = p_board_id and zone_id = p_token_id::text;
  return (select version from public.boards where id = p_board_id);
end;
$$;

CREATE FUNCTION public.board_apply_patch(p_board_id uuid, p_token_id uuid, p_side text, p_hidden boolean, p_label text, p_owner_id uuid, p_version integer, p_explored text, p_seen uuid[], p_hp_current integer, p_hp_max integer, p_conditions text[], p_exhaustion integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens
    set side = p_side, hidden = p_hidden, label = p_label, owner_id = p_owner_id,
        ambient_script = case when p_side = 'ambient' then ambient_script end,
        hp_current = p_hp_current, hp_max = p_hp_max,
        conditions = p_conditions, exhaustion = p_exhaustion,
        death_successes = case when p_hp_current > 0 then 0 else death_successes end,
        death_failures = case when p_hp_current > 0 then 0 else death_failures end,
        stable = stable and coalesce(p_hp_current, 0) <= 0
    where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

CREATE FUNCTION public.board_apply_place_many(p_board_id uuid, p_version integer, p_tokens jsonb, p_explored text, p_seen uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  insert into public.tokens (
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, darkvision_feet,
    light, visible_to_party, hidden, ambient_script, monster_id, hp_current, hp_max, bars, border_color,
    conditions, exhaustion, death_successes, death_failures, stable, notice_dc, portrait
  )
  select r.id, p_board_id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, coalesce(r.darkvision_feet, 0), r.light, false, r.hidden, r.ambient_script, r.monster_id,
         r.hp_current, r.hp_max, coalesce(r.bars, '[null,null,null]'::jsonb), r.border_color,
         coalesce(r.conditions, '{}'), coalesce(r.exhaustion, 0), coalesce(r.death_successes, 0),
         coalesce(r.death_failures, 0), coalesce(r.stable, false), r.notice_dc, r.portrait
    from jsonb_array_elements(p_tokens) as e (value),
         lateral jsonb_populate_record(null::public.tokens, e.value) r;
  insert into public.token_secrets (token_id, copy_of)
  select (e.value ->> 'id')::uuid, (e.value ->> 'copy_of')::uuid
    from jsonb_array_elements(p_tokens) as e (value)
   where e.value ->> 'copy_of' is not null;
  if exists (
    select 1
      from public.token_secrets s
      join public.tokens original on original.id = s.copy_of
     where s.token_id in (select (e.value ->> 'id')::uuid from jsonb_array_elements(p_tokens) as e (value))
       and (original.board_id <> p_board_id
            or exists (select 1 from public.token_secrets of_copy where of_copy.token_id = original.id))
  ) then
    raise exception 'a copy is of a token of this board that is not a copy' using errcode = '22023';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  -- Each row moved the version on its own; the board has changed once. Setting a value that is
  -- already there would only make the touch trigger move it again.
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

CREATE FUNCTION public.board_apply_remove(p_board_id uuid, p_token_id uuid, p_version integer, p_secret jsonb, p_schema_version integer, p_explored text, p_seen uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  delete from public.tokens where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  if p_secret is not null then
    update public.board_secrets set data = p_secret where board_id = p_board_id;
    update public.boards set schema_version = p_schema_version where id = p_board_id;
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  return (select version from public.boards where id = p_board_id);
end;
$$;

CREATE FUNCTION public.board_apply_remove_many(p_board_id uuid, p_version integer, p_token_ids uuid[], p_explored text, p_seen uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  removed int;
begin
  perform public.board_lock_at(p_board_id, p_version);
  delete from public.tokens
   where board_id = p_board_id and id = any (p_token_ids);
  get diagnostics removed = row_count;
  if removed <> (select count(distinct id) from unnest(p_token_ids) as id) then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

CREATE FUNCTION public.board_apply_sight(p_board_id uuid, p_explored text, p_seen uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.fog (board_id, group_key, explored)
  values (p_board_id, 'party', public.fog_union(null, p_explored))
  on conflict (board_id, group_key) do update
    set explored = public.fog_union(public.fog.explored, excluded.explored),
        updated_at = clock_timestamp();
  update public.tokens t
    set visible_to_party = t.id = any(coalesce(p_seen, '{}'))
    where t.board_id = p_board_id
      and (t.side in ('foe', 'neutral') or (t.side = 'ambient' and t.ambient_script is not null))
      and t.visible_to_party is distinct from (t.id = any(coalesce(p_seen, '{}')));
end;
$$;

CREATE FUNCTION public.board_apply_transfer(p_from uuid, p_from_version integer, p_to uuid, p_to_version integer, p_moves jsonb, p_from_secret jsonb, p_from_schema integer, p_to_secret jsonb, p_to_schema integer, p_from_explored text, p_from_seen uuid[], p_to_explored text, p_to_seen uuid[]) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  moved int;
  campaign uuid;
begin
  if p_from = p_to then
    raise exception 'a board cannot be moved onto itself' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_from;
  if campaign is not null then
    perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || campaign::text, 0));
    if exists (select 1 from public.combats c where c.campaign_id = campaign) then
      raise exception 'combat_running' using errcode = '55000';
    end if;
  end if;
  if p_from < p_to then
    perform public.board_lock_at(p_from, p_from_version);
    perform public.board_lock_at(p_to, p_to_version);
  else
    perform public.board_lock_at(p_to, p_to_version);
    perform public.board_lock_at(p_from, p_from_version);
  end if;
  if (select campaign_id from public.boards where id = p_from)
     is distinct from (select campaign_id from public.boards where id = p_to) then
    raise exception 'the boards are of different campaigns' using errcode = 'P0002';
  end if;

  update public.tokens t
     set board_id = p_to, x = m.x, y = m.y, visible_to_party = false
    from jsonb_to_recordset(p_moves) as m (id uuid, x int, y int)
   where t.id = m.id and t.board_id = p_from;
  get diagnostics moved = row_count;
  if moved <> jsonb_array_length(p_moves) then
    raise exception 'no such token' using errcode = 'P0002';
  end if;

  if p_from_secret is not null then
    update public.board_secrets set data = p_from_secret where board_id = p_from;
    update public.boards set schema_version = p_from_schema where id = p_from;
  end if;
  if p_to_secret is not null then
    update public.board_secrets set data = p_to_secret where board_id = p_to;
    update public.boards set schema_version = p_to_schema where id = p_to;
  end if;
  perform public.board_apply_sight(p_from, p_from_explored, p_from_seen);
  perform public.board_apply_sight(p_to, p_to_explored, p_to_seen);
  -- Each moved row touched the version of the board it went to; the source never heard of it. Each board
  -- has changed once, and setting a value that is already there would only make the touch trigger move it again.
  update public.boards set version = p_from_version + 1 where id = p_from and version <> p_from_version + 1;
  update public.boards set version = p_to_version + 1 where id = p_to and version <> p_to_version + 1;
  return jsonb_build_object('from_version', p_from_version + 1, 'to_version', p_to_version + 1);
end;
$$;

CREATE FUNCTION public.board_apply_walks(p_board_id uuid, p_version integer, p_moves jsonb, p_places jsonb, p_explored text, p_seen uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid;
  answered bigint;
  current_version int;
begin
  if jsonb_typeof(p_moves) is distinct from 'array' or jsonb_array_length(p_moves) > 40
    or jsonb_typeof(p_places) is distinct from 'array' or jsonb_array_length(p_places) > 40
  then
    raise exception 'a walk is a list of at most 40 moves and 40 places' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  answered := (public.turn_state_lock(campaign)).answered_seq;
  select b.version into current_version from public.boards b where b.id = p_board_id for update;
  if exists (select 1 from public.board_secrets s where s.board_id = p_board_id and s.ambient_seq = answered) then
    return current_version;
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  update public.tokens t set x = m.x, y = m.y
    from jsonb_to_recordset(p_moves) as m (id uuid, x int, y int)
    where t.id = m.id and t.board_id = p_board_id;
  insert into public.token_walks as w (token_id, board_id, home_x, home_y, last_x, last_y, leg)
    select k.id, p_board_id, k.home_x, k.home_y, k.last_x, k.last_y, coalesce(k.leg, 0)
    from jsonb_to_recordset(p_places) as k (id uuid, home_x int, home_y int, last_x int, last_y int, leg int)
    join public.tokens t on t.id = k.id and t.board_id = p_board_id
    on conflict (token_id) do update
      set home_x = excluded.home_x, home_y = excluded.home_y, last_x = excluded.last_x, last_y = excluded.last_y,
        leg = excluded.leg;
  perform public.board_apply_sight(p_board_id, p_explored, p_seen);
  update public.board_secrets set ambient_seq = answered where board_id = p_board_id;
  -- Each token moved the version on its own; the board has changed once.
  update public.boards set version = p_version + 1 where id = p_board_id and version <> p_version + 1;
  return p_version + 1;
end;
$$;

CREATE FUNCTION public.board_apply_walks_again(p_board_id uuid, p_version integer, p_moves jsonb, p_places jsonb, p_explored text, p_seen uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid;
begin
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.turn_state_lock(campaign);
  perform 1 from public.boards b where b.id = p_board_id for update;
  update public.board_secrets set ambient_seq = null where board_id = p_board_id;
  return public.board_apply_walks(p_board_id, p_version, p_moves, p_places, p_explored, p_seen);
end;
$$;

CREATE FUNCTION public.board_create(p_campaign_id uuid, p_name text, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_background_asset_id uuid, p_tokens jsonb, p_explored text, p_source_map_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  created public.boards;
begin
  insert into public.boards (campaign_id, name, map_snapshot, schema_version, background_asset_id, source_map_id)
  values (p_campaign_id, p_name, p_snapshot, p_schema_version, p_background_asset_id, p_source_map_id)
  returning * into created;
  insert into public.board_secrets (board_id, data) values (created.id, p_secret);
  insert into public.tokens (
    id, board_id, side, owner_id, character_id, x, y, size, category, label, speed_feet, light, visible_to_party, hidden,
    monster_id, hp_current, hp_max, bars, border_color, conditions, exhaustion, death_successes, death_failures, stable,
    ambient_script, portrait
  )
  select r.id, created.id, r.side, r.owner_id, r.character_id, r.x, r.y, r.size, r.category, r.label,
         r.speed_feet, r.light, r.visible_to_party, r.hidden, r.monster_id, r.hp_current, r.hp_max,
         coalesce(r.bars, '[null,null,null]'::jsonb), r.border_color, coalesce(r.conditions, '{}'),
         coalesce(r.exhaustion, 0), coalesce(r.death_successes, 0), coalesce(r.death_failures, 0),
         coalesce(r.stable, false), r.ambient_script, r.portrait
    from jsonb_populate_recordset(null::public.tokens, p_tokens) r;
  insert into public.fog (board_id, group_key, explored) values (created.id, 'party', p_explored);
  update public.campaigns set active_board_id = created.id
    where id = p_campaign_id and active_board_id is null;
  return jsonb_build_object('id', created.id, 'version', (select version from public.boards where id = created.id));
end;
$$;

CREATE FUNCTION public.board_create_once(p_campaign_id uuid, p_name text, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_background_asset_id uuid, p_tokens jsonb, p_explored text, p_source_map_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  found_ jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('boards:' || p_campaign_id::text, 0));
  select jsonb_build_object('id', b.id, 'version', b.version, 'reused', true)
    into found_
    from public.boards b
   where b.campaign_id = p_campaign_id and b.source_map_id = p_source_map_id
   order by b.created_at desc
   limit 1;
  return coalesce(found_, public.board_create(p_campaign_id, p_name, p_schema_version, p_snapshot, p_secret,
    p_background_asset_id, p_tokens, p_explored, p_source_map_id));
end;
$$;

CREATE FUNCTION public.board_delete(p_board_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid;
begin
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null or not public.is_campaign_gm(campaign) then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.turn_state_lock(campaign);
  delete from public.boards b where b.id = p_board_id;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
end;
$$;

CREATE FUNCTION public.board_keep_marks(p_board_id uuid, p_token_id uuid, p_marks jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if jsonb_typeof(p_marks) is distinct from 'array' or jsonb_array_length(p_marks) > 800 then
    raise exception 'the marks are a list of at most 800' using errcode = '22023';
  end if;
  insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc, cells)
  select distinct on (k.zone_id) p_board_id, k.zone_id, p_token_id, k.score, k.dc, k.cells
  from jsonb_to_recordset(p_marks) as k(zone_id text, score int, dc int, cells int[])
  order by k.zone_id, k.score desc
  on conflict (board_id, zone_id, token_id) do update
    set score = excluded.score, dc = excluded.dc, cells = excluded.cells, noticed_at = now()
    where excluded.score > m.score or excluded.cells <> m.cells;
end;
$$;

CREATE FUNCTION public.board_keep_search(p_board_id uuid, p_token_id uuid, p_marks jsonb, p_bump boolean, p_snapshot jsonb, p_secret jsonb, p_schema_version integer, p_explored text, p_seen uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if jsonb_typeof(p_marks) is distinct from 'array' or jsonb_array_length(p_marks) > 800 then
    raise exception 'the marks are a list of at most 800' using errcode = '22023';
  end if;
  if (p_snapshot is null) <> (p_secret is null) or (p_snapshot is null) <> (p_schema_version is null) then
    raise exception 'a map to write needs its snapshot, its secret and its schema version' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tokens t where t.id = p_token_id and t.board_id = p_board_id) then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc, how, cells)
  select distinct on (k.zone_id) p_board_id, k.zone_id, p_token_id, k.score, k.dc, 'search', k.cells
  from jsonb_to_recordset(p_marks) as k(zone_id text, score int, dc int, cells int[])
  order by k.zone_id, k.score desc
  on conflict (board_id, zone_id, token_id) do update
    set score = excluded.score, dc = excluded.dc, cells = excluded.cells, how = 'search', noticed_at = now()
    where m.score is null or excluded.score > m.score or excluded.cells <> m.cells;
  if p_snapshot is not null then
    perform public.board_apply_door(
      p_board_id, (select b.version from public.boards b where b.id = p_board_id), p_schema_version,
      p_snapshot, p_secret, p_explored, p_seen
    );
  elsif p_bump then
    update public.boards set version = version + 1 where id = p_board_id;
  end if;
end;
$$;

CREATE FUNCTION public.board_keep_steps(p_board_id uuid, p_token_id uuid, p_zones text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if cardinality(p_zones) > 800 then
    raise exception 'the steps are a list of at most 800' using errcode = '22023';
  end if;
  insert into public.board_secret_marks (board_id, zone_id, token_id, score, dc, how)
  select p_board_id, z, p_token_id, null, null, 'step' from unnest(p_zones) as z
  on conflict (board_id, zone_id, token_id) do nothing;
end;
$$;

CREATE FUNCTION public.board_lock_at(p_board_id uuid, p_version integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  current_version int;
begin
  select version into current_version from public.boards where id = p_board_id for update;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if current_version <> p_version then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
end;
$$;

CREATE FUNCTION public.board_move_attacked(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_combat uuid, p_round integer, p_position integer, p_feet integer, p_request_key uuid, p_tokens jsonb, p_sheets jsonb, p_spent jsonb, p_events jsonb, p_fell boolean, p_marks jsonb DEFAULT '[]'::jsonb, p_snapshot jsonb DEFAULT NULL::jsonb, p_secret jsonb DEFAULT NULL::jsonb, p_schema_version integer DEFAULT NULL::integer, p_steps text[] DEFAULT '{}'::text[], p_trap jsonb DEFAULT NULL::jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats := public.combat_lock(p_combat);
  moved int;
  applied jsonb;
begin
  if c.id is null then
    raise exception 'the turn has moved' using errcode = '55000';
  end if;
  if (p_snapshot is null) <> (p_secret is null) or (p_snapshot is null) <> (p_schema_version is null) then
    raise exception 'a map to write needs its snapshot, its secret and its schema version' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = c.campaign_id and g.request_key = p_request_key
  ) then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  moved := public.board_apply_move(
    p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen, p_combat, p_round, p_position, p_feet
  );
  applied := public.combat_apply(
    p_combat, p_round, p_position, p_request_key, p_board_id, moved, p_tokens, p_sheets, p_spent, p_events
  );
  if not (applied ->> 'applied')::boolean then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  if p_fell then
    update public.combatants set fell_round = c.round where combat_id = c.id and token_id = p_token_id;
  end if;
  perform public.board_keep_marks(p_board_id, p_token_id, p_marks);
  perform public.board_keep_steps(p_board_id, p_token_id, p_steps);
  if p_trap is not null then
    perform public.board_spring_trap(p_board_id, p_token_id, p_trap);
  end if;
  if p_snapshot is not null then
    perform public.board_apply_door(
      p_board_id, (select b.version from public.boards b where b.id = p_board_id), p_schema_version,
      p_snapshot, p_secret, p_explored, p_seen
    );
  end if;
  return (select b.version from public.boards b where b.id = p_board_id);
end;
$$;

CREATE FUNCTION public.board_move_noticing(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_marks jsonb, p_combat uuid DEFAULT NULL::uuid, p_round integer DEFAULT NULL::integer, p_position integer DEFAULT NULL::integer, p_feet integer DEFAULT NULL::integer, p_snapshot jsonb DEFAULT NULL::jsonb, p_secret jsonb DEFAULT NULL::jsonb, p_schema_version integer DEFAULT NULL::integer, p_steps text[] DEFAULT '{}'::text[], p_trap jsonb DEFAULT NULL::jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid;
  new_version int;
begin
  if (p_snapshot is null) <> (p_secret is null) or (p_snapshot is null) <> (p_schema_version is null) then
    raise exception 'a map to write needs its snapshot, its secret and its schema version' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.turn_state_lock(campaign);
  if p_combat is null then
    new_version := public.board_apply_move(p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen);
  else
    new_version := public.board_apply_move(
      p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen, p_combat, p_round, p_position, p_feet
    );
  end if;
  perform public.board_keep_marks(p_board_id, p_token_id, p_marks);
  perform public.board_keep_steps(p_board_id, p_token_id, p_steps);
  if p_trap is not null then
    perform public.board_spring_trap(p_board_id, p_token_id, p_trap);
  end if;
  if p_snapshot is not null then
    new_version := public.board_apply_door(
      p_board_id, new_version, p_schema_version, p_snapshot, p_secret, p_explored, p_seen
    );
  end if;
  return new_version;
end;
$$;

CREATE FUNCTION public.board_search(p_campaign uuid, p_board uuid, p_board_version integer, p_request_key uuid, p_token_id uuid, p_events jsonb, p_marks jsonb, p_bump boolean, p_combat uuid DEFAULT NULL::uuid, p_round integer DEFAULT NULL::integer, p_position integer DEFAULT NULL::integer, p_spent jsonb DEFAULT '[]'::jsonb, p_snapshot jsonb DEFAULT NULL::jsonb, p_secret jsonb DEFAULT NULL::jsonb, p_schema_version integer DEFAULT NULL::integer, p_explored text DEFAULT NULL::text, p_seen uuid[] DEFAULT NULL::uuid[]) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  applied jsonb;
begin
  if p_combat is null then
    applied := public.board_apply_effects(p_campaign, p_board, p_board_version, p_request_key, '[]', '[]', p_events);
  else
    applied := public.combat_apply(
      p_combat, p_round, p_position, p_request_key, p_board, p_board_version, '[]', '[]', p_spent, p_events
    );
  end if;
  if not (applied ->> 'applied')::boolean then
    return applied;
  end if;
  perform public.board_keep_search(
    p_board, p_token_id, p_marks, p_bump, p_snapshot, p_secret, p_schema_version, p_explored, p_seen
  );
  return jsonb_build_object(
    'applied', true, 'board_version', (select b.version from public.boards b where b.id = p_board)
  );
end;
$$;

CREATE FUNCTION public.board_secret_act(p_board_id uuid, p_zone_id text, p_action text, p_dc integer, p_tokens uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists (select 1 from public.boards b where b.id = p_board_id) then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if p_action in ('rearm', 'disarm') then
    insert into public.board_secret_states as s (board_id, zone_id, armed)
    values (p_board_id, p_zone_id, p_action = 'rearm')
    on conflict (board_id, zone_id) do update set armed = excluded.armed;
  elsif p_action = 'found' then
    insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc, how)
    select p_board_id, p_zone_id, t.id, p_dc, p_dc, 'gm'
    from public.tokens t where t.board_id = p_board_id and t.id = any (p_tokens)
    on conflict (board_id, zone_id, token_id) do update
      set score = excluded.score, dc = excluded.dc, how = 'gm', noticed_at = now()
      where m.score is null or excluded.score > m.score;
    update public.boards set version = version + 1 where id = p_board_id;
  else
    raise exception 'an action is rearm, disarm or found' using errcode = '22023';
  end if;
end;
$$;

CREATE FUNCTION public.board_set_route(p_board_id uuid, p_token_id uuid, p_route jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  at_x int;
  at_y int;
begin
  select t.x, t.y into at_x, at_y from public.tokens t where t.id = p_token_id and t.board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  if p_route is null then
    update public.token_walks set route = null, leg = 0 where token_id = p_token_id;
    return;
  end if;
  if jsonb_typeof(p_route) is distinct from 'array' or jsonb_array_length(p_route) not between 1 and 20
    or exists (
      select 1 from jsonb_array_elements(p_route) cell
      where jsonb_typeof(cell) is distinct from 'object'
        or (cell ->> 'x') !~ '^[0-9]{1,2}$' or (cell ->> 'y') !~ '^[0-9]{1,2}$'
        or (cell ->> 'x')::int > 59 or (cell ->> 'y')::int > 59
    )
  then
    raise exception 'a route is one to twenty cells of the map' using errcode = '22023';
  end if;
  insert into public.token_walks (token_id, board_id, home_x, home_y, last_x, last_y, route, leg)
    values (p_token_id, p_board_id, at_x, at_y, at_x, at_y, p_route, 0)
    on conflict (token_id) do update set route = excluded.route, leg = 0;
end;
$_$;

CREATE FUNCTION public.board_snapshot_is_public(snapshot jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare
  packed bytea;
  octet int;
begin
  if jsonb_typeof(snapshot) is distinct from 'object'
    or jsonb_typeof(snapshot -> 'edges') is distinct from 'string'
    or jsonb_typeof(snapshot -> 'zones') is distinct from 'array'
    or jsonb_typeof(snapshot -> 'tokens') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(snapshot -> 'zones') > 0 or jsonb_array_length(snapshot -> 'tokens') > 0 then
    return false;
  end if;
  begin
    packed := decode(snapshot ->> 'edges', 'base64');
  exception when others then
    return false;
  end;
  for i in 0 .. length(packed) - 1 loop
    octet := get_byte(packed, i);
    if (octet >> 4) >= 6 or (octet & 15) >= 6 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

CREATE FUNCTION public.board_spring_trap(p_board_id uuid, p_token_id uuid, p_trap jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid;
  e jsonb;
  first_ boolean := true;
begin
  if jsonb_typeof(p_trap) is distinct from 'object'
    or p_trap - 'zone_id' - 'count' - 'rearms' - 'effect_key' - 'line_key' - 'events' <> '{}'::jsonb
    or jsonb_typeof(p_trap -> 'events') is distinct from 'array'
  then
    raise exception 'a trap is {zone_id, count, rearms, effect_key, line_key, events}' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  if (p_trap ->> 'count')::int <> 1 and not exists (
    select 1 from public.board_secret_states s where s.board_id = p_board_id and s.zone_id = p_trap ->> 'zone_id'
  ) then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  insert into public.board_secret_states as s (board_id, zone_id, armed, times_sprung, pending_token_id, pending_key)
  values (
    p_board_id, p_trap ->> 'zone_id', (p_trap ->> 'rearms')::boolean, (p_trap ->> 'count')::int, p_token_id,
    (p_trap ->> 'effect_key')::uuid
  )
  on conflict (board_id, zone_id) do update
    set armed = excluded.armed, times_sprung = excluded.times_sprung,
        pending_token_id = excluded.pending_token_id, pending_key = excluded.pending_key
    where s.armed and s.pending_key is null and s.times_sprung = excluded.times_sprung - 1;
  if not found then
    raise exception 'the board has changed' using errcode = '40001';
  end if;
  for e in select x from jsonb_array_elements(p_trap -> 'events') x loop
    if jsonb_typeof(e) <> 'object'
      or e - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'body' <> '{}'::jsonb
      or e ->> 'kind' is distinct from 'narration' or e ->> 'visibility' is distinct from 'all'
    then
      raise exception 'the line of a trap is a narration for everybody' using errcode = '22023';
    end if;
    perform public.append_game_event(
      campaign, e ->> 'actor_kind', (e ->> 'actor_user_id')::uuid, (e ->> 'actor_seat_id')::uuid,
      'narration', 'all', null, e -> 'body', case when first_ then (p_trap ->> 'line_key')::uuid end
    );
    first_ := false;
  end loop;
end;
$$;

CREATE FUNCTION public.board_town(p_board uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  of_campaign uuid;
  shown text[];
begin
  select b.campaign_id into of_campaign from public.boards b
  where b.id = p_board and public.is_campaign_member(b.campaign_id);
  if of_campaign is null then
    raise exception 'only who sits at the table hears its people' using errcode = '42501';
  end if;
  select coalesce(array_agg(t.ambient_script), '{}') into shown from public.tokens t
  where t.board_id = p_board and t.ambient_script like 'vecino-%' and not t.hidden
    and (t.visible_to_party or public.is_campaign_gm(of_campaign));
  return (
    with towns as (
      select p.place_id, p.data from public.place_townsfolk p where p.campaign_id = of_campaign
    )
    select jsonb_build_object(
      'people', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', who ->> 'id', 'portrait', who -> 'portrait', 'lines', who -> 'lines') order by who ->> 'id'), '[]'::jsonb)
        from towns, jsonb_array_elements(towns.data -> 'people') who
        where who ->> 'id' = any (shown)
      ),
      'talks', (
        select coalesce(jsonb_agg(talk order by towns.place_id, n), '[]'::jsonb)
        from towns, jsonb_array_elements(towns.data -> 'talks') with ordinality as spoken (talk, n)
        where not exists (
          select 1 from jsonb_array_elements(talk) said where (said ->> 'who' = any (shown)) is not true
        )
      )
    )
  );
end;
$$;

CREATE FUNCTION public.board_trap_settle(p_board_id uuid, p_zone_id text, p_key uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.board_secret_states s set pending_token_id = null, pending_key = null
  where s.board_id = p_board_id and s.zone_id = p_zone_id and s.pending_key = p_key;
$$;

CREATE FUNCTION public.boards_limit() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  perform pg_advisory_xact_lock(hashtextextended('boards:' || new.campaign_id::text, 0));
  if (select count(*) from public.boards where campaign_id = new.campaign_id) >= 20 then
    raise exception 'board limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.boards_touch() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.updated_at := clock_timestamp();
  if new.version = old.version then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.campaign_days_close_short_rest() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.short_rest := '{}'::uuid[];
  return new;
end;
$$;

CREATE FUNCTION public.campaign_end(p_campaign uuid, p_xp integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  caller uuid := (select auth.uid());
  already timestamptz;
  names jsonb;
begin
  if caller is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table ends its adventure' using errcode = '42501';
  end if;
  if p_xp is null or p_xp not between 0 and 1000000 then
    raise exception 'the experience goes from 0 to 1000000' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  select c.ended_at into already from public.campaigns c where c.id = p_campaign for update;
  if already is not null then
    return jsonb_build_object('changed', false, 'reason', 'already_ended', 'session', null);
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    return jsonb_build_object('changed', false, 'reason', 'combat_running', 'session', null);
  end if;
  if p_xp > 0 then
    with given as (
      update public.characters ch
      set data = jsonb_set(ch.data, '{xp}', to_jsonb(coalesce((ch.data ->> 'xp')::int, 0) + p_xp))
      where ch.id in (
        select sc.character_id from public.seat_characters sc
        join public.campaign_seats s on s.id = sc.seat_id
        where s.campaign_id = p_campaign
      )
      returning ch.data ->> 'name' as name
    )
    select jsonb_agg(name order by name) into names from given;
    if names is not null then
      perform public.append_game_event(
        p_campaign, 'person', caller, null, 'award', 'all', null,
        jsonb_build_object('who', names, 'of', 'xp', 'what', '', 'amount', p_xp), null
      );
    end if;
  end if;
  update public.campaigns set ended_at = now() where id = p_campaign;
  return jsonb_build_object(
    'changed', true, 'reason', null, 'session', public.session_end(p_campaign) #> '{session,number}'
  );
end;
$$;

CREATE FUNCTION public.campaign_ending(p_campaign uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table ends its adventure' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'ended', (select c.ended_at is not null from public.campaigns c where c.id = p_campaign),
    'beaten', (
      select coalesce(jsonb_agg(t.monster_id order by t.monster_id), '[]'::jsonb)
      from public.tokens t join public.boards b on b.id = t.board_id
      where b.campaign_id = p_campaign and t.monster_id is not null
        and ((t.side = 'foe' and t.hp_current <= 0) or 'surrendered' = any(t.conditions))
    ),
    'party', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'name', ch.data ->> 'name',
            'level', (select sum((k ->> 'level')::int) from jsonb_array_elements(ch.data -> 'classes') k)
          )
          order by s.position, ch.data ->> 'name'
        ),
        '[]'::jsonb
      )
      from public.seat_characters sc
      join public.campaign_seats s on s.id = sc.seat_id
      join public.characters ch on ch.id = sc.character_id
      where s.campaign_id = p_campaign
    )
  );
end;
$$;

CREATE FUNCTION public.campaign_seats_clear_characters() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  delete from public.seat_characters where seat_id = new.id;
  return null;
end;
$$;

CREATE FUNCTION public.campaign_seats_limit() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  perform pg_advisory_xact_lock(hashtextextended('seats:' || new.campaign_id::text, 0));
  if (select count(*) from public.campaign_seats where campaign_id = new.campaign_id) >= 8 then
    raise exception 'seat limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.campaign_set_current_scene(p_campaign uuid, p_scene uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a campaign says where the group is' using errcode = '42501';
  end if;
  update public.campaigns set current_scene_id = p_scene where id = p_campaign;
end;
$$;

CREATE FUNCTION public.campaigns_add_owner() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.campaign_members (campaign_id, user_id, role)
  values (new.id, new.owner_id, 'gm');
  return new;
end;
$$;

CREATE FUNCTION public.campaigns_limit() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  perform pg_advisory_xact_lock(hashtextextended('campaigns:' || new.owner_id::text, 0));
  if (select count(*) from public.campaigns where owner_id = new.owner_id) >= 20 then
    raise exception 'campaign limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

CREATE TABLE public.campaign_seats (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    controller text NOT NULL,
    user_id uuid,
    character_id uuid,
    "position" integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT campaign_seats_ai_has_no_person CHECK (((controller = 'player'::text) OR (user_id IS NULL))),
    CONSTRAINT campaign_seats_controller_check CHECK ((controller = ANY (ARRAY['player'::text, 'ai'::text]))),
    CONSTRAINT campaign_seats_position_check CHECK (("position" >= 1))
);

CREATE FUNCTION public.cast_seat_character(p_seat public.campaign_seats, p_player uuid, p_character uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  sheet public.characters;
begin
  select * into sheet from public.characters where id = p_character;
  if p_player is null or not found or sheet.owner_id <> p_player then
    raise exception 'not a character of the person in the seat' using errcode = '42501';
  end if;
  if sheet.profile_id <> (select c.profile_id from public.campaigns c where c.id = p_seat.campaign_id)
  then
    raise exception 'the character belongs to another ruleset' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || p_seat.campaign_id::text, 0));
  if exists (
    select 1 from public.seat_characters sc
    join public.campaign_seats s on s.id = sc.seat_id
    where s.campaign_id = p_seat.campaign_id and sc.character_id = p_character and sc.seat_id <> p_seat.id
  ) then
    raise exception 'the character already plays in another seat' using errcode = '22023';
  end if;
  insert into public.seat_characters (seat_id, character_id, principal)
  values (
    p_seat.id, p_character,
    not exists (select 1 from public.seat_characters where seat_id = p_seat.id)
  )
  on conflict do nothing;
end;
$$;

CREATE FUNCTION public.character_award(p_campaign uuid, p_request_key uuid, p_sheet jsonb, p_body jsonb, p_caster uuid DEFAULT NULL::uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  character_ uuid := (p_sheet ->> 'character_id')::uuid;
  held jsonb := p_sheet -> 'concentration';
  found_stamp timestamptz;
begin
  if p_campaign is null or p_request_key is null
    or p_sheet - 'character_id' - 'updated_at' - 'coins' - 'equipment' - 'keepsakes' - 'spent_slots' - 'concentration'
      is distinct from '{}'::jsonb
    or jsonb_typeof(p_sheet -> 'coins') is distinct from 'object'
    or jsonb_typeof(p_sheet -> 'equipment') is distinct from 'array'
    or jsonb_typeof(p_sheet -> 'keepsakes') is distinct from 'array'
    or jsonb_typeof(p_sheet -> 'spent_slots') is distinct from 'object'
  then
    raise exception 'an award has a campaign, a key and a sheet {character_id, updated_at, coins, equipment, keepsakes, spent_slots}'
      using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return 'written';
  end if;
  if not exists (
    select 1 from public.seat_characters sc
    join public.campaign_seats c on c.id = sc.seat_id
    where c.campaign_id = p_campaign and sc.character_id = character_
  ) then
    raise exception 'the character does not play in the campaign' using errcode = '22023';
  end if;
  select ch.updated_at into found_stamp from public.characters ch where ch.id = character_ for update;
  if found_stamp is distinct from (p_sheet ->> 'updated_at')::timestamptz then
    return 'stale';
  end if;
  -- A sheet with no things of the story has no list of them, and one with no slots spent does not say so.
  update public.characters ch set data = (ch.data - 'keepsakes' - 'spentSlots')
    || jsonb_build_object('coins', p_sheet -> 'coins', 'equipment', p_sheet -> 'equipment')
    || case when p_sheet -> 'keepsakes' = '[]'::jsonb then '{}'::jsonb
      else jsonb_build_object('keepsakes', p_sheet -> 'keepsakes') end
    || case when p_sheet -> 'spent_slots' = '{}'::jsonb then '{}'::jsonb
      else jsonb_build_object('spentSlots', p_sheet -> 'spent_slots') end
  where ch.id = character_;
  if held is not null then
    insert into public.character_concentration (character_id, spell_id, level)
    values (character_, held ->> 'spell_id', (held ->> 'level')::int)
    on conflict (character_id) do update set spell_id = excluded.spell_id, level = excluded.level;
  end if;
  perform public.append_game_event(
    p_campaign, case when p_caster is null then 'ai_gm' else 'person' end, p_caster, null, 'award', 'all', null, p_body, p_request_key
  );
  return 'written';
end;
$$;

CREATE FUNCTION public.character_portrait(p_character uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select c.portrait_asset_id
    from public.characters c
   where c.id = p_character
     and (c.owner_id = (select auth.uid()) or public.runs_character_table(c.id));
$$;

CREATE FUNCTION public.character_set_hit_points(p_character_id uuid, p_current integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  changed int;
begin
  update public.characters
     set data = jsonb_set(data, '{hitPoints,current}', to_jsonb(greatest(p_current, 0)))
   where id = p_character_id and data #> '{hitPoints,current}' is not null;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

CREATE FUNCTION public.character_spend_slot(p_character uuid, p_slot jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  key_ text := p_slot ->> 'key';
  spent int;
begin
  if key_ is null or key_ !~ '^([1-9]|pact|sorcery-points|free-[a-z0-9-]{1,60})$'
    or not public.game_event_int_between(p_slot -> 'was', 0, 100)
    or p_slot - 'key' - 'was' <> '{}'::jsonb
  then
    raise exception 'a slot is {key, was}' using errcode = '22023';
  end if;
  select coalesce((ch.data #>> array['spentSlots', key_])::int, 0) into spent
  from public.characters ch where ch.id = p_character for update;
  if spent is distinct from (p_slot ->> 'was')::int then
    raise exception 'the slots have changed' using errcode = 'BD003';
  end if;
  update public.characters ch set data = jsonb_set(
    ch.data, '{spentSlots}', coalesce(ch.data -> 'spentSlots', '{}'::jsonb) || jsonb_build_object(key_, spent + 1)
  )
  where ch.id = p_character;
end;
$_$;

CREATE FUNCTION public.character_use_feature(p_character uuid, p_use jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  feature_ text := p_use ->> 'feature';
  uses jsonb := coalesce(p_use -> 'uses', to_jsonb(1));
  used int;
begin
  if not public.game_event_slug_ok(p_use -> 'feature')
    or not public.game_event_int_between(p_use -> 'max', 1, 100)
    or not public.game_event_int_between(uses, 1, 100)
  then
    raise exception 'a use is {feature, max, uses}' using errcode = '22023';
  end if;
  insert into public.character_wear (character_id) values (p_character) on conflict do nothing;
  select coalesce((w.spent_features ->> feature_)::int, 0) + (uses #>> '{}')::int into used
  from public.character_wear w where w.character_id = p_character for update;
  if used > (p_use ->> 'max')::int then
    raise exception 'no uses left of that feature' using errcode = '22023';
  end if;
  update public.character_wear set spent_features = jsonb_set(spent_features, array[feature_], to_jsonb(used))
  where character_id = p_character;
end;
$$;

CREATE FUNCTION public.characters_limit() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.characters where id = new.id) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('characters:' || new.owner_id::text, 0));
  if (select count(*) from public.characters where owner_id = new.owner_id) >= 200 then
    raise exception 'character limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.characters_touch() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if new.portrait_asset_id is distinct from old.portrait_asset_id
    and new.data = old.data and new.schema_version = old.schema_version
  then
    return new;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

CREATE FUNCTION public.claim_combat_step(p_campaign uuid, p_lease_seconds integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  c public.combats := public.combat_lock(state.combat_id);
  campaign public.campaigns;
  kind text;
  lease uuid := gen_random_uuid();
  upto bigint;
  combat jsonb;
begin
  if state.busy_until is not null then
    return null;
  end if;
  kind := public.combat_step_kind(state, c);
  if kind is null or (kind <> 'close' and (state.retry_at > now() or coalesce(state.gm_step in ('review', 'person'), false))) then
    return null;
  end if;
  select * into campaign from public.campaigns g where g.id = p_campaign;
  if kind in ('foe', 'answer') and campaign.gm_mode = 'humano' then
    update public.turn_states set gm_step = 'person', attempts = 0, retry_at = null, updated_at = now()
    where campaign_id = p_campaign;
    return null;
  end if;
  if kind = 'companion' and state.acting_seat_id is null then
    return null;
  end if;
  select coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
    into upto;
  update public.turn_states set
    answering_upto = case when kind in ('foe', 'answer') then upto else answering_upto end,
    busy_until = now() + make_interval(secs => p_lease_seconds), lease_id = lease,
    step_combat_id = c.id, step_kind = kind, updated_at = now()
  where campaign_id = p_campaign;
  combat := jsonb_build_object('combat_id', c.id, 'round', c.round, 'position', c.turn_position, 'kind', kind);
  if kind = 'companion' then
    return jsonb_build_object(
      'step', 'companion', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
      'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'seat_id', state.acting_seat_id,
      'combat', combat
    );
  end if;
  return jsonb_build_object(
    'step', 'gm', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
    'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'answering_upto', upto,
    'combat', combat
  );
end;
$$;

CREATE FUNCTION public.claim_session_notes(p_campaign uuid, p_min_chars integer, p_max_chars integer, p_lease_seconds integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  open_ public.game_sessions;
  held public.session_notes;
  lease uuid := gen_random_uuid();
  said bigint;
  last_seq bigint;
begin
  select * into open_ from public.game_sessions s where s.campaign_id = p_campaign and s.ended_at is null;
  if not found then
    return null;
  end if;
  insert into public.session_notes (session_id, up_to) values (open_.id, open_.from_seq - 1)
  on conflict (session_id) do nothing;
  select * into held from public.session_notes n where n.session_id = open_.id for update;
  if held.lease_until > now() then
    return null;
  end if;
  -- A line with no text, such as a roll, is told in about 60 characters.
  select max(l.total), max(l.seq) filter (where l.total <= p_max_chars or l.place = 1) into said, last_seq
  from (
    select e.seq, row_number() over (order by e.seq) as place,
      sum(coalesce(pg_catalog.char_length(e.body ->> 'text'), 60)) over (order by e.seq) as total
    from public.game_events e where e.campaign_id = p_campaign and e.seq > held.up_to
  ) l;
  if said is null or said < p_min_chars then
    return null;
  end if;
  update public.session_notes n set
    lease_id = lease, lease_until = now() + make_interval(secs => p_lease_seconds)
  where n.session_id = open_.id;
  return jsonb_build_object(
    'lease_id', lease, 'session_id', open_.id, 'text', held.text, 'from_seq', held.up_to + 1, 'to_seq', last_seq
  );
end;
$$;

CREATE FUNCTION public.claim_session_summary(p_campaign uuid, p_number integer, p_lease_seconds integer, p_retry boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.claim_turn_step(p_campaign uuid, p_lease_seconds integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states;
  campaign public.campaigns;
  seat public.campaign_seats;
  lease uuid := gen_random_uuid();
  upto bigint;
begin
  if p_lease_seconds is null or p_lease_seconds not between 1 and 600 then
    raise exception 'a lease lasts from 1 second to 10 minutes' using errcode = '22023';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null then
    return null;
  end if;
  if state.busy_until is not null and state.busy_until <= now() then
    perform public.turn_record_failure(p_campaign, 'timeout', true);
    state := public.turn_state_lock(p_campaign);
  end if;
  if state.combat_id is not null then
    return public.claim_combat_step(p_campaign, p_lease_seconds);
  end if;
  if state.busy_until is not null or state.retry_at > now()
    or state.phase = 'players' or state.gm_step in ('review', 'person')
  then
    return null;
  end if;
  select * into campaign from public.campaigns c where c.id = p_campaign;

  if state.phase = 'gm' then
    if campaign.gm_mode = 'humano' then
      update public.turn_states set gm_step = 'person', attempts = 0, retry_at = null, updated_at = now()
      where campaign_id = p_campaign;
      return null;
    end if;
    select coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
      into upto;
    update public.turn_states set
      answering_upto = upto, busy_until = now() + make_interval(secs => p_lease_seconds),
      lease_id = lease, step_combat_id = null, step_kind = null, updated_at = now()
    where campaign_id = p_campaign;
    return jsonb_build_object(
      'step', 'gm', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
      'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'answering_upto', upto
    );
  end if;

  seat := public.turn_next_companion(p_campaign, state.companion_after);
  if seat.id is null then
    perform public.turn_settle(p_campaign);
    return null;
  end if;
  update public.turn_states set
    acting_seat_id = seat.id, busy_until = now() + make_interval(secs => p_lease_seconds),
    lease_id = lease, step_combat_id = null, step_kind = null, updated_at = now()
  where campaign_id = p_campaign;
  return jsonb_build_object(
    'step', 'companion', 'round', state.round, 'lease_id', lease, 'attempt', state.attempts + 1,
    'owner_id', campaign.owner_id, 'gm_mode', campaign.gm_mode, 'seat_id', seat.id
  );
end;
$$;

CREATE FUNCTION public.clean_table_list(p_items text[]) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(item order by first_at), '{}')
  from (
    select btrim(raw) as item, min(at) as first_at
    from unnest(p_items) with ordinality as t(raw, at)
    where btrim(raw) <> ''
    group by btrim(raw)
  ) deduped;
$$;

CREATE FUNCTION public.close_idle_session(p_campaign uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.combat_advance(p_combat uuid, p_round integer, p_position integer, p_next_round integer, p_next_position integer, p_events jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats := public.combat_lock(p_combat);
begin
  if c.id is null or c.round <> p_round or c.turn_position <> p_position then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if not (
    (p_next_round = c.round and p_next_position > c.turn_position) or p_next_round = c.round + 1
  ) or not exists (
    select 1 from public.combatants k where k.combat_id = c.id and k.position = p_next_position
  ) then
    raise exception 'that is not the turn that follows' using errcode = '22023';
  end if;
  update public.combatants set
    moved_feet = 0, dashes = 0, action_used = false, bonus_used = false, attacks_made = 0,
    disengaged = false, dodging = false, reaction_used = false, surged = false, marks = '{}'
  where combat_id = c.id and position = p_next_position;
  update public.combats set
    round = p_next_round, turn_position = p_next_position, turn_done = false, version = version + 1
  where id = c.id;
  perform public.combat_append_events(c.campaign_id, p_events, null);
  perform public.combat_enter_turn(c.id);
  return jsonb_build_object('applied', true, 'round', p_next_round, 'position', p_next_position);
end;
$$;

CREATE FUNCTION public.combat_append_events(p_campaign uuid, p_events jsonb, p_key uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  events jsonb := coalesce(p_events, '[]'::jsonb);
  e jsonb;
  appended int := 0;
begin
  if jsonb_typeof(events) <> 'array' or jsonb_array_length(events) > 100 then
    raise exception 'the events of a combat are a list of at most 100' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(events) x loop
    if jsonb_typeof(e) <> 'object' or (
      e - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'audience_user_id' - 'body'
        <> '{}'::jsonb
      or e ->> 'kind' is null or e ->> 'kind' not in ('combat', 'combat_roll', 'combat_effect', 'combat_area', 'award')
    ) then
      raise exception 'an event that is not of a combat' using errcode = '22023';
    end if;
    perform public.append_game_event(
      p_campaign, e ->> 'actor_kind', (e ->> 'actor_user_id')::uuid, (e ->> 'actor_seat_id')::uuid,
      e ->> 'kind', e ->> 'visibility', (e ->> 'audience_user_id')::uuid, e -> 'body',
      case when appended = 0 then p_key end
    );
    appended := appended + 1;
  end loop;
  return appended;
end;
$$;

CREATE FUNCTION public.combat_apply(p_combat uuid, p_round integer, p_position integer, p_request_key uuid, p_board uuid, p_board_version integer, p_tokens jsonb, p_sheets jsonb, p_spent jsonb, p_events jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats := public.combat_lock(p_combat);
  tokens_ jsonb := coalesce(p_tokens, '[]'::jsonb);
  sheets jsonb := coalesce(p_sheets, '[]'::jsonb);
  spent jsonb := coalesce(p_spent, '[]'::jsonb);
  e jsonb;
  board_version int;
begin
  if p_request_key is null or jsonb_typeof(coalesce(p_events, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_events, '[]'::jsonb)) = 0
    or jsonb_typeof(tokens_) <> 'array' or jsonb_typeof(sheets) <> 'array' or jsonb_typeof(spent) <> 'array'
  then
    raise exception 'an action has a key, lists and at least one line' using errcode = '22023';
  end if;
  if c.id is null then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = c.campaign_id and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  if c.round <> p_round or c.turn_position <> p_position then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  if p_board is distinct from c.board_id then
    raise exception 'that is not the board of this combat' using errcode = '22023';
  end if;
  select b.version into board_version from public.boards b where b.id = c.board_id for update;
  if board_version <> p_board_version then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;

  perform public.combat_write_tokens(c.board_id, tokens_);
  perform public.combat_write_sheets(c.board_id, sheets);

  for e in select x from jsonb_array_elements(spent) x loop
    if jsonb_typeof(e) <> 'object' or e - 'token_id' - 'moved_feet' - 'dashes' - 'attacks_made' - 'action_used'
      - 'bonus_used' - 'disengaged' - 'dodging' - 'reaction_used' - 'surged' - 'marks' - 'aftermath' <> '{}'::jsonb
      or jsonb_typeof(coalesce(e -> 'marks', '[]'::jsonb)) <> 'array'
      or exists (
        select 1 from jsonb_array_elements(coalesce(e -> 'marks', '[]'::jsonb)) m
        where not public.game_event_slug_ok(m)
      )
    then
      raise exception 'what is spent is {token_id, moved_feet, dashes, ...}' using errcode = '22023';
    end if;
    update public.combatants k set
      moved_feet = k.moved_feet + coalesce((e ->> 'moved_feet')::int, 0),
      dashes = k.dashes + coalesce((e ->> 'dashes')::smallint, 0),
      attacks_made = case when e ? 'surged' then 0
        else k.attacks_made + coalesce((e ->> 'attacks_made')::smallint, 0) end,
      action_used = not e ? 'surged' and (k.action_used or coalesce((e ->> 'action_used')::boolean, false)),
      surged = k.surged or e ? 'surged',
      aftermath = coalesce(e -> 'aftermath', k.aftermath),
      marks = k.marks || array(select jsonb_array_elements_text(coalesce(e -> 'marks', '[]'::jsonb))),
      bonus_used = k.bonus_used or coalesce((e ->> 'bonus_used')::boolean, false),
      disengaged = k.disengaged or coalesce((e ->> 'disengaged')::boolean, false),
      dodging = k.dodging or coalesce((e ->> 'dodging')::boolean, false),
      reaction_used = k.reaction_used or coalesce((e ->> 'reaction_used')::boolean, false)
    where k.combat_id = c.id and k.token_id = (e ->> 'token_id')::uuid;
    if not found then
      raise exception 'no such combatant' using errcode = 'P0002';
    end if;
  end loop;

  if jsonb_array_length(tokens_) > 0 or jsonb_array_length(spent) > 0 then
    -- Each row touched the version of the board once; the board has changed once. What is spent moves it as
    -- well: two requests that change no token must not both find the same turn to spend.
    update public.boards set version = p_board_version + 1 where id = c.board_id and version <> p_board_version + 1;
    board_version := p_board_version + 1;
  end if;
  perform public.combat_append_events(c.campaign_id, p_events, p_request_key);
  update public.combats set version = version + 1 where id = c.id;
  return jsonb_build_object('applied', true, 'board_version', board_version);
end;
$$;

CREATE FUNCTION public.combat_begin(p_campaign uuid, p_board uuid, p_combatants jsonb, p_events jsonb, p_started_by uuid DEFAULT NULL::uuid, p_id uuid DEFAULT NULL::uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states;
  id_ uuid;
  first_position int;
begin
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    raise exception 'combat_running' using errcode = '55000';
  end if;
  if not exists (
    select 1 from public.campaigns c where c.id = p_campaign and c.active_board_id = p_board
  ) then
    raise exception 'not_active_board' using errcode = '22023';
  end if;
  insert into public.combats (id, campaign_id, board_id, turn_position, started_by)
  values (coalesce(p_id, gen_random_uuid()), p_campaign, p_board, 1, p_started_by)
  returning id into id_;
  perform public.combat_set_combatants(id_, p_combatants);
  select min(k.position) into first_position from public.combatants k where k.combat_id = id_;
  update public.combats set turn_position = first_position where id = id_;
  update public.turn_states set combat_id = id_ where campaign_id = p_campaign;
  perform public.combat_append_events(p_campaign, p_events, null);
  if state.lease_id is null then
    perform public.combat_enter_turn(id_);
  end if;
  return id_;
end;
$$;

CREATE FUNCTION public.combat_close_short_rest() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.campaign_days set short_rest = '{}'::uuid[]
  where campaign_id = new.campaign_id and short_rest <> '{}'::uuid[];
  return null;
end;
$$;

CREATE FUNCTION public.combat_enter_turn(p_combat uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats;
  slot public.combatants;
  mode text;
begin
  select * into c from public.combats where id = p_combat;
  select k.* into slot from public.combatants k
  where k.combat_id = p_combat and k.position = c.turn_position
  order by (k.controller = 'player') desc, (k.controller = 'companion') desc, k.token_id
  limit 1;
  select g.gm_mode into mode from public.campaigns g where g.id = c.campaign_id;
  update public.turn_states set
    round = round + 1,
    phase = case slot.controller when 'player' then 'players' when 'companion' then 'companions' else 'gm' end,
    gm_step = case when slot.controller = 'gm' or slot.controller is null
      then case when mode = 'humano' then 'person' else 'ai' end end,
    acting_seat_id = case when slot.controller = 'companion' then slot.seat_id end,
    proposal_id = null, opened_by = null, opened_seq = null, answering_upto = null, companion_after = null,
    attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
    step_combat_id = null, step_kind = null,
    updated_at = now()
  where campaign_id = c.campaign_id;
end;
$$;

CREATE FUNCTION public.combat_finish(p_combat uuid, p_events jsonb, p_ended text[] DEFAULT '{}'::text[]) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats := public.combat_lock(p_combat);
begin
  if c.id is null then
    return false;
  end if;
  perform public.combat_append_events(c.campaign_id, p_events, null);
  update public.tokens t set
    conditions = array(
      select x.id from unnest(t.conditions) with ordinality x (id, n) where x.id <> all (p_ended) order by x.n
    )
  where t.id in (select k.token_id from public.combatants k where k.combat_id = c.id)
    and t.conditions && p_ended
    and not 'unconscious' = any (t.conditions);
  delete from public.combats where id = c.id;
  return true;
end;
$$;

CREATE FUNCTION public.combat_hold_reaction(p_combat uuid, p_token_id uuid, p_hold boolean) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats := public.combat_lock(p_combat);
begin
  if c.id is null or p_hold is null then
    return false;
  end if;
  update public.combatants set hold_reaction = p_hold where combat_id = c.id and token_id = p_token_id;
  if not found then
    return false;
  end if;
  update public.combats set version = version + 1 where id = c.id;
  return true;
end;
$$;

CREATE FUNCTION public.combat_join(p_combat uuid, p_round integer, p_position integer, p_combatants jsonb, p_events jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats := public.combat_lock(p_combat);
  holders uuid[];
  new_position int;
  kept boolean;
begin
  if c.id is null or c.round <> p_round or c.turn_position <> p_position then
    return jsonb_build_object('applied', false, 'reason', 'turn_moved');
  end if;
  select coalesce(array_agg(k.token_id), '{}') into holders
  from public.combatants k where k.combat_id = c.id and k.position = c.turn_position;
  perform public.combat_set_combatants(c.id, p_combatants);
  select coalesce(
    (select min(k.position) from public.combatants k where k.combat_id = c.id and k.token_id = any(holders)),
    (select min(k.position) from public.combatants k where k.combat_id = c.id and k.position >= c.turn_position),
    (select min(k.position) from public.combatants k where k.combat_id = c.id)
  ) into new_position;
  update public.combats set turn_position = new_position, version = version + 1 where id = c.id;
  perform public.combat_append_events(c.campaign_id, p_events, null);
  select exists (
    select 1 from public.combatants k where k.combat_id = c.id and k.token_id = any(holders)
  ) into kept;
  if not kept then
    update public.combats set turn_done = false where id = c.id;
    perform public.combat_enter_turn(c.id);
  end if;
  return jsonb_build_object('applied', true, 'round', c.round, 'position', new_position);
end;
$$;

CREATE TABLE public.combats (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    board_id uuid NOT NULL,
    round integer DEFAULT 1 NOT NULL,
    turn_position integer NOT NULL,
    turn_done boolean DEFAULT false NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    started_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT combats_round_check CHECK ((round >= 1)),
    CONSTRAINT combats_turn_position_check CHECK ((turn_position >= 1)),
    CONSTRAINT combats_version_check CHECK ((version >= 1))
);

CREATE FUNCTION public.combat_lock(p_combat uuid) RETURNS public.combats
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid;
  c public.combats;
begin
  select k.campaign_id into campaign from public.combats k where k.id = p_combat;
  if campaign is null then
    return null;
  end if;
  perform public.turn_state_lock(campaign);
  select * into c from public.combats k where k.id = p_combat for update;
  return c;
end;
$$;

CREATE FUNCTION public.combat_reopen_if_asked(p_campaign uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  pending record;
begin
  if state.campaign_id is null or state.phase <> 'players' then
    return;
  end if;
  select e.seq, e.actor_user_id into pending
  from public.game_events e
  where e.campaign_id = p_campaign and e.seq > state.answered_seq and e.actor_kind = 'person'
    and public.turn_opens_round(p_campaign, e.actor_user_id, e.kind, e.body)
  order by e.seq
  limit 1;
  if found then
    perform public.turn_start_round(p_campaign, pending.actor_user_id, pending.seq);
  end if;
end;
$$;

CREATE FUNCTION public.combat_set_combatants(p_combat uuid, p_combatants jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.combats;
  incoming jsonb := coalesce(p_combatants, '[]'::jsonb);
  e jsonb;
begin
  select * into c from public.combats where id = p_combat;
  if jsonb_typeof(incoming) <> 'array' or jsonb_array_length(incoming) not between 1 and 200 then
    raise exception 'the order of a combat is a list of 1 to 200' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(incoming) x loop
    if jsonb_typeof(e) <> 'object'
      or e - 'token_id' - 'position' - 'initiative' - 'initiative_bonus' - 'surprised' - 'controller' - 'seat_id'
        <> '{}'::jsonb
    then
      raise exception 'a combatant is {token_id, position, initiative, controller, ...}' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.tokens t where t.id = (e ->> 'token_id')::uuid and t.board_id = c.board_id
    ) then
      raise exception 'no such token' using errcode = 'P0002';
    end if;
    if e ->> 'seat_id' is not null and not exists (
      select 1 from public.campaign_seats s where s.id = (e ->> 'seat_id')::uuid and s.campaign_id = c.campaign_id
    ) then
      raise exception 'no such seat' using errcode = 'P0002';
    end if;
  end loop;

  delete from public.combatants k
  where k.combat_id = p_combat
    and k.token_id not in (select (x ->> 'token_id')::uuid from jsonb_array_elements(incoming) x);
  insert into public.combatants (
    combat_id, token_id, position, initiative, initiative_bonus, surprised, controller, seat_id
  )
  select p_combat, (x ->> 'token_id')::uuid, (x ->> 'position')::int, (x ->> 'initiative')::int,
         coalesce((x ->> 'initiative_bonus')::int, 0), coalesce((x ->> 'surprised')::boolean, false),
         x ->> 'controller', (x ->> 'seat_id')::uuid
  from jsonb_array_elements(incoming) x
  on conflict (combat_id, token_id) do update set
    position = excluded.position, initiative = excluded.initiative,
    initiative_bonus = excluded.initiative_bonus, surprised = excluded.surprised,
    controller = excluded.controller, seat_id = excluded.seat_id;
end;
$$;

CREATE FUNCTION public.combat_slot_controller(p_combat uuid, p_position integer) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select k.controller from public.combatants k
  where k.combat_id = p_combat and k.position = p_position
  order by (k.controller = 'player') desc, (k.controller = 'companion') desc, k.token_id
  limit 1;
$$;

CREATE TABLE public.turn_states (
    campaign_id uuid NOT NULL,
    round bigint DEFAULT 0 NOT NULL,
    phase text DEFAULT 'players'::text NOT NULL,
    gm_step text,
    proposal_id uuid,
    opened_by uuid,
    opened_seq bigint,
    answering_upto bigint,
    answered_seq bigint DEFAULT 0 NOT NULL,
    companion_after integer,
    acting_seat_id uuid,
    attempts smallint DEFAULT 0 NOT NULL,
    retry_at timestamp with time zone,
    last_error text,
    busy_until timestamp with time zone,
    lease_id uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    combat_id uuid,
    step_combat_id uuid,
    step_kind text,
    CONSTRAINT turn_states_answered_seq_check CHECK ((answered_seq >= 0)),
    CONSTRAINT turn_states_answering_upto_check CHECK ((answering_upto >= 0)),
    CONSTRAINT turn_states_attempts_check CHECK (((attempts >= 0) AND (attempts <= 3))),
    CONSTRAINT turn_states_check CHECK (((phase = 'gm'::text) = (gm_step IS NOT NULL))),
    CONSTRAINT turn_states_check1 CHECK (((busy_until IS NULL) = (lease_id IS NULL))),
    CONSTRAINT turn_states_check2 CHECK (((step_combat_id IS NULL) = (step_kind IS NULL))),
    CONSTRAINT turn_states_companion_after_check CHECK ((companion_after >= 0)),
    CONSTRAINT turn_states_gm_step_check CHECK ((gm_step = ANY (ARRAY['ai'::text, 'review'::text, 'person'::text]))),
    CONSTRAINT turn_states_last_error_check CHECK ((last_error = ANY (ARRAY['unavailable'::text, 'timeout'::text, 'invalid_reply'::text, 'out_of_budget'::text, 'no_board'::text, 'not_configured'::text]))),
    CONSTRAINT turn_states_opened_seq_check CHECK ((opened_seq > 0)),
    CONSTRAINT turn_states_phase_check CHECK ((phase = ANY (ARRAY['players'::text, 'gm'::text, 'companions'::text]))),
    CONSTRAINT turn_states_round_check CHECK ((round >= 0)),
    CONSTRAINT turn_states_step_kind_check CHECK ((step_kind = ANY (ARRAY['foe'::text, 'answer'::text, 'companion'::text, 'close'::text])))
);

CREATE FUNCTION public.combat_step_kind(p_state public.turn_states, p_combat public.combats) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case
    when p_combat.turn_done or s.controller is null then 'close'
    when p_state.phase = 'companions' then 'companion'
    when p_state.phase = 'gm' then case when s.controller = 'gm' then 'foe' else 'answer' end
  end
  from (select public.combat_slot_controller(p_combat.id, p_combat.turn_position) as controller) s;
$$;

CREATE FUNCTION public.combat_turn_user_acts(p_campaign uuid, p_user uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1
    from public.combats c
    join public.combatants k on k.combat_id = c.id and k.position = c.turn_position
    join public.tokens t on t.id = k.token_id
    where c.campaign_id = p_campaign and t.owner_id = p_user
  );
$$;

CREATE FUNCTION public.combat_write_sheets(p_board uuid, p_sheets jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e jsonb;
begin
  for e in select x from jsonb_array_elements(p_sheets) x loop
    if jsonb_typeof(e) <> 'object' or e - 'character_id' - 'current' - 'temporary' - 'use' - 'slot' - 'concentration' <> '{}'::jsonb then
      raise exception 'a sheet change is {character_id, current, temporary, use, slot, concentration}' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.tokens t where t.character_id = (e ->> 'character_id')::uuid and t.board_id = p_board
    ) then
      raise exception 'no such character on this board' using errcode = 'P0002';
    end if;
    update public.characters ch set data = jsonb_set(
      jsonb_set(
        ch.data, '{hitPoints,current}',
        case when e ? 'current' then to_jsonb(greatest((e ->> 'current')::int, 0)) else ch.data #> '{hitPoints,current}' end
      ),
      '{hitPoints,temporary}',
      case when e ? 'temporary' then to_jsonb(greatest((e ->> 'temporary')::int, 0))
        else coalesce(ch.data #> '{hitPoints,temporary}', '0'::jsonb) end
    )
    where ch.id = (e ->> 'character_id')::uuid and ch.data #> '{hitPoints,current}' is not null;
    if e ? 'use' then
      perform public.character_use_feature((e ->> 'character_id')::uuid, e -> 'use');
    end if;
    if e ? 'slot' then
      perform public.character_spend_slot((e ->> 'character_id')::uuid, e -> 'slot');
    end if;
    if e ? 'concentration' then
      insert into public.character_concentration (character_id, spell_id, level)
      values (
        (e ->> 'character_id')::uuid, e #>> '{concentration,spell_id}', (e #>> '{concentration,level}')::int
      )
      on conflict (character_id) do update set spell_id = excluded.spell_id, level = excluded.level;
      -- After the row above: what the spell before it did goes with that one.
      if e -> 'concentration' ? 'lasting' then
        insert into public.lasting_effects (token_id, effect)
        select t.id, e #> '{concentration,lasting}' from public.tokens t
        where t.character_id = (e ->> 'character_id')::uuid and t.board_id = p_board
          and not exists (select 1 from public.token_secrets s where s.token_id = t.id and s.copy_of is not null)
        on conflict (token_id) do update set effect = excluded.effect;
      end if;
    end if;
  end loop;
end;
$$;

CREATE FUNCTION public.combat_write_tokens(p_board uuid, p_tokens jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e jsonb;
begin
  for e in select x from jsonb_array_elements(p_tokens) x loop
    if jsonb_typeof(e) <> 'object' or e - 'id' - 'hp_current' - 'conditions' - 'exhaustion'
      - 'death_successes' - 'death_failures' - 'stable' <> '{}'::jsonb
    then
      raise exception 'a token change is {id, hp_current, conditions, ...}' using errcode = '22023';
    end if;
    update public.tokens t set
      hp_current = case when e ? 'hp_current' and t.character_id is null
        then (e ->> 'hp_current')::int else t.hp_current end,
      conditions = case when e ? 'conditions'
        then array(select jsonb_array_elements_text(e -> 'conditions')) else t.conditions end,
      exhaustion = case when e ? 'exhaustion' then (e ->> 'exhaustion')::smallint else t.exhaustion end,
      death_successes = case when e ? 'death_successes'
        then (e ->> 'death_successes')::smallint else t.death_successes end,
      death_failures = case when e ? 'death_failures'
        then (e ->> 'death_failures')::smallint else t.death_failures end,
      stable = case when e ? 'stable' then (e ->> 'stable')::boolean else t.stable end
    where t.id = (e ->> 'id')::uuid and t.board_id = p_board;
    if not found then
      raise exception 'no such token' using errcode = 'P0002';
    end if;
  end loop;
end;
$$;

CREATE FUNCTION public.combats_released() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.turn_states set
    combat_id = null,
    phase = case when lease_id is null then 'players' else phase end,
    gm_step = case when lease_id is null then null else gm_step end,
    proposal_id = case when lease_id is null then null else proposal_id end,
    companion_after = case when lease_id is null then null else companion_after end,
    acting_seat_id = case when lease_id is null then null else acting_seat_id end,
    attempts = case when lease_id is null then 0 else attempts end,
    retry_at = case when lease_id is null then null else retry_at end,
    last_error = case when lease_id is null then null else last_error end,
    answering_upto = case when lease_id is null then null else answering_upto end,
    updated_at = now()
  where campaign_id = old.campaign_id and (combat_id is null or combat_id = old.id);
  return null;
end;
$$;

CREATE FUNCTION public.combats_touch() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if new.version = old.version then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.concentration_drop(p_token uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  delete from public.character_concentration c
  where c.character_id = (select t.character_id from public.tokens t where t.id = p_token);
  update public.tokens t set conditions = array_remove(t.conditions, 'concentrating')
  where t.id = p_token and 'concentrating' = any (t.conditions);
$$;

CREATE FUNCTION public.concentration_mark() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if tg_op = 'DELETE' then
    update public.tokens t set conditions = array_remove(t.conditions, 'concentrating')
    where t.character_id = old.character_id and 'concentrating' = any (t.conditions);
  else
    update public.tokens t set conditions = t.conditions || 'concentrating'::text
    where t.character_id = new.character_id and not 'concentrating' = any (t.conditions);
  end if;
  return null;
end;
$$;

CREATE FUNCTION public.concentration_saved(p_campaign uuid, p_request_key uuid, p_token uuid, p_kept boolean, p_events jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e jsonb;
  place int := 0;
begin
  if p_campaign is null or p_request_key is null or p_token is null or p_kept is null then
    raise exception 'a save has a campaign, a key, a token and its result' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return;
  end if;
  for e in select value from jsonb_array_elements(p_events) loop
    perform public.append_game_event(
      p_campaign, e ->> 'actor_kind', (e ->> 'actor_user_id')::uuid, (e ->> 'actor_seat_id')::uuid,
      e ->> 'kind', e ->> 'visibility', null, e -> 'body', case when place = 0 then p_request_key end
    );
    place := place + 1;
  end loop;
  if not p_kept then
    perform public.concentration_drop(p_token);
  end if;
end;
$$;

CREATE FUNCTION public.concentration_unmarked() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  delete from public.character_concentration c where c.character_id = new.character_id;
  return null;
end;
$$;

CREATE FUNCTION public.create_gm_proposal(p_campaign uuid, p_board uuid, p_user uuid, p_input text, p_blocks jsonb, p_calls jsonb, p_names jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.create_invite(p_seat uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  seat public.campaign_seats;
  token text;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table invites to its seats' using errcode = '42501';
  end if;
  if seat.controller <> 'player' or seat.user_id is not null then
    raise exception 'only a free player seat takes an invitation' using errcode = '22023';
  end if;
  delete from public.campaign_invites where seat_id = p_seat and used_at is null;
  token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  insert into public.campaign_invites (token_hash, seat_id, created_by, expires_at)
  values (
    pg_catalog.sha256(convert_to(token, 'UTF8')),
    p_seat,
    (select auth.uid()),
    now() + interval '7 days'
  );
  return token;
end;
$$;

CREATE FUNCTION public.default_display_name() RETURNS text
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  select 'Alma errante ' || (1000 + floor(random() * 9000))::int::text;
$$;

CREATE FUNCTION public.delete_account_of(p_user uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  delete from auth.audit_log_entries where payload ->> 'actor_id' = p_user::text;
  delete from public.campaigns where owner_id = p_user;
  delete from auth.users where id = p_user;
end;
$$;

CREATE FUNCTION public.delete_campaign(p_campaign uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.discard_gm_proposal(p_id uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_campaign uuid;
begin
  select campaign_id into v_campaign from public.gm_proposals
    where id = p_id and status = 'pending';
  if not found or not public.is_campaign_gm(v_campaign) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || v_campaign::text, 0));
  perform 1 from public.gm_proposals where id = p_id and status = 'pending' for update;
  if not found then
    return false;
  end if;
  update public.gm_proposals set status = 'discarded', decided_at = now() where id = p_id;
  update public.turn_states set gm_step = 'person', proposal_id = null, updated_at = now()
  where campaign_id = v_campaign and proposal_id = p_id and phase = 'gm' and gm_step = 'review';
  return true;
end;
$$;

CREATE FUNCTION public.dossier_save(p_campaign uuid, p_data jsonb, p_version integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  stored int;
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a campaign keeps its dossier' using errcode = '42501';
  end if;
  if p_data is null or p_version is null or p_version < 0 then
    raise exception 'a dossier and the version read are required' using errcode = '22023';
  end if;
  if p_version = 0 then
    insert into public.campaign_dossiers (campaign_id, data)
    values (p_campaign, p_data)
    on conflict (campaign_id) do nothing
    returning version into stored;
  else
    update public.campaign_dossiers
    set data = p_data, version = version + 1, updated_at = now()
    where campaign_id = p_campaign and version = p_version
    returning version into stored;
  end if;
  if stored is null then
    raise exception 'the dossier changed since it was read' using errcode = '40001';
  end if;
  return stored;
end;
$$;

CREATE FUNCTION public.drop_seat_member(p_campaign uuid, p_user uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.end_gm_answer(p_campaign uuid, p_round bigint) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states;
  c public.combats;
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table ends their answer' using errcode = '42501';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or state.phase <> 'gm' or state.gm_step <> 'person'
    or state.round is distinct from p_round
  then
    return false;
  end if;
  if state.combat_id is not null then
    c := public.combat_lock(state.combat_id);
    if public.combat_step_kind(state, c) is distinct from 'answer' then
      return false;
    end if;
    update public.turn_states set
      answered_seq = greatest(
        answered_seq,
        coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
      )
    where campaign_id = p_campaign;
    perform public.combat_enter_turn(c.id);
    return true;
  end if;
  perform public.turn_enter_companions(
    p_campaign,
    coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 0)
  );
  return true;
end;
$$;

CREATE FUNCTION public.is_table_list(p_items text[]) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select coalesce(
    cardinality(p_items) <= 10
    and not exists (
      select 1 from unnest(p_items) as item
      where item is null or char_length(btrim(item)) not between 1 and 120
    ),
    false
  );
$$;

CREATE TABLE public.campaigns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    title text NOT NULL,
    profile_id text NOT NULL,
    kind text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    allow_physical_dice boolean DEFAULT false NOT NULL,
    play_mode text DEFAULT 'normal'::text NOT NULL,
    gm_mode text DEFAULT 'ia'::text NOT NULL,
    lines text[] DEFAULT '{}'::text[] NOT NULL,
    veils text[] DEFAULT '{}'::text[] NOT NULL,
    romance boolean DEFAULT false NOT NULL,
    active_board_id uuid,
    current_scene_id uuid,
    distance_unit text DEFAULT 'm'::text NOT NULL,
    reply_length text DEFAULT 'breve'::text NOT NULL,
    bar_colors text[] DEFAULT ARRAY['#c93c3c'::text, '#3f9d57'::text, '#3b78d4'::text] NOT NULL,
    ended_at timestamp with time zone,
    CONSTRAINT campaigns_bar_colors_check CHECK (((cardinality(bar_colors) = 3) AND (array_ndims(bar_colors) = 1) AND ((bar_colors[1] ~ '^#[0-9a-f]{6}$'::text) IS TRUE) AND ((bar_colors[2] ~ '^#[0-9a-f]{6}$'::text) IS TRUE) AND ((bar_colors[3] ~ '^#[0-9a-f]{6}$'::text) IS TRUE))),
    CONSTRAINT campaigns_distance_unit_check CHECK ((distance_unit = ANY (ARRAY['m'::text, 'ft'::text]))),
    CONSTRAINT campaigns_gm_mode_check CHECK ((gm_mode = ANY (ARRAY['ia'::text, 'copiloto'::text, 'humano'::text]))),
    CONSTRAINT campaigns_kind_check CHECK ((kind = ANY (ARRAY['sandbox'::text, 'campaign'::text]))),
    CONSTRAINT campaigns_lines_check CHECK (public.is_table_list(lines)),
    CONSTRAINT campaigns_play_mode_check CHECK ((play_mode = ANY (ARRAY['facil'::text, 'normal'::text, 'heroe'::text]))),
    CONSTRAINT campaigns_profile_id_check CHECK ((profile_id ~ '^[a-z0-9][a-z0-9.-]{0,63}$'::text)),
    CONSTRAINT campaigns_reply_length_check CHECK ((reply_length = ANY (ARRAY['breve'::text, 'normal'::text, 'detallado'::text]))),
    CONSTRAINT campaigns_title_check CHECK ((((char_length(title) >= 1) AND (char_length(title) <= 80)) AND (title = btrim(title)))),
    CONSTRAINT campaigns_veils_check CHECK (public.is_table_list(veils))
);

CREATE FUNCTION public.ensure_sandbox(p_profile_id text) RETURNS public.campaigns
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  uid uuid := (select auth.uid());
  found_row public.campaigns;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('sandbox:' || uid::text, 0));
  select * into found_row from public.campaigns where owner_id = uid and kind = 'sandbox';
  if found then
    return found_row;
  end if;
  insert into public.campaigns (owner_id, title, profile_id, kind)
  values (uid, 'Mesa de pruebas', p_profile_id, 'sandbox')
  returning * into found_row;
  return found_row;
end;
$$;

CREATE FUNCTION public.export_assets() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id, 'kind', a.kind, 'bytes', a.bytes, 'width', a.width,
        'height', a.height, 'status', a.status, 'created_at', a.created_at
      )
      order by a.created_at, a.id
    ),
    '[]'::jsonb
  )
  from public.assets a
  where a.owner_id = (select auth.uid());
$$;

CREATE FUNCTION public.export_campaigns() RETURNS TABLE(id uuid, title text, profile_id text, kind text, created_at timestamp with time zone, role text, member_count integer, owned_by_you boolean, play_mode text, gm_mode text, lines text[], veils text[], romance boolean, distance_unit text, reply_length text, bar_colors text[])
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select
    c.id,
    c.title,
    c.profile_id,
    c.kind,
    c.created_at,
    me.role,
    (select count(*)::int from public.campaign_members m where m.campaign_id = c.id),
    c.owner_id = (select auth.uid()),
    c.play_mode,
    c.gm_mode,
    c.lines,
    c.veils,
    c.romance,
    c.distance_unit,
    c.reply_length,
    c.bar_colors
  from public.campaign_members me
  join public.campaigns c on c.id = me.campaign_id
  where me.user_id = (select auth.uid())
  order by c.created_at, c.id;
$$;

CREATE FUNCTION public.export_character_wear() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'character_id', w.character_id, 'spent_hit_dice', w.spent_hit_dice, 'days_without_food', w.days_without_food,
        'hunger_levels', w.hunger_levels, 'thirst_levels', w.thirst_levels, 'empty_waterskins', w.empty_waterskins,
        'sleepless_nights', w.sleepless_nights
      )
      order by w.character_id
    ),
    '[]'::jsonb
  )
  from public.character_wear w
  join public.characters ch on ch.id = w.character_id
  where ch.owner_id = (select auth.uid());
$$;

CREATE FUNCTION public.export_dossiers() RETURNS TABLE(campaign_id uuid, data jsonb, version integer, updated_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select d.campaign_id, d.data, d.version, d.updated_at
  from public.campaign_dossiers d
  where public.is_campaign_gm(d.campaign_id)
  order by d.updated_at, d.campaign_id;
$$;

CREATE FUNCTION public.export_game_events() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'campaign_id', e.campaign_id, 'seq', e.seq, 'actor_kind', e.actor_kind,
        'actor_user_id', e.actor_user_id, 'kind', e.kind, 'visibility', e.visibility,
        'audience_user_id', e.audience_user_id, 'body', e.body, 'created_at', e.created_at
      )
      order by e.created_at, e.campaign_id, e.seq
    ),
    '[]'::jsonb
  )
  from public.game_events e
  where (select auth.uid()) in (e.actor_user_id, e.audience_user_id)
    and (e.visibility <> 'gm' or public.is_campaign_gm(e.campaign_id));
$$;

CREATE FUNCTION public.export_game_sessions() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_agg(
      public.game_session_json(s) || jsonb_build_object('summary_gm', s.summary_gm)
      order by s.campaign_id, s.number
    ),
    '[]'::jsonb
  )
  from public.game_sessions s
  where s.campaign_id in (
    select m.campaign_id from public.campaign_members m
    where m.user_id = (select auth.uid()) and m.role = 'gm'
  );
$$;

CREATE TABLE public.gm_proposals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    board_id uuid NOT NULL,
    requested_by uuid NOT NULL,
    input text,
    blocks jsonb NOT NULL,
    calls jsonb NOT NULL,
    names jsonb DEFAULT '{}'::jsonb NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_at timestamp with time zone,
    CONSTRAINT gm_proposals_blocks_check CHECK (((jsonb_typeof(blocks) = 'array'::text) AND (jsonb_array_length(blocks) <= 40))),
    CONSTRAINT gm_proposals_calls_check CHECK (((jsonb_typeof(calls) = 'array'::text) AND (jsonb_array_length(calls) <= 8))),
    CONSTRAINT gm_proposals_check CHECK (((status = 'pending'::text) = (decided_at IS NULL))),
    CONSTRAINT gm_proposals_input_check CHECK (((input IS NULL) OR (char_length(input) <= 2000))),
    CONSTRAINT gm_proposals_names_check CHECK ((jsonb_typeof(names) = 'object'::text)),
    CONSTRAINT gm_proposals_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'discarded'::text])))
);

COMMENT ON COLUMN public.gm_proposals.input IS 'Free text written by the gm. Deleted with the campaign, like the dossier.';

CREATE FUNCTION public.export_gm_proposals() RETURNS SETOF public.gm_proposals
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select p.*
  from public.gm_proposals p
  where public.is_campaign_gm(p.campaign_id)
  order by p.created_at, p.id;
$$;

CREATE FUNCTION public.export_roll_secrets() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at, s.roll_id), '[]'::jsonb)
  from public.roll_secrets s
  join public.rolls r on r.id = s.roll_id
  where r.actor_id = (select auth.uid());
$$;

CREATE FUNCTION public.export_rolls() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.id), '[]'::jsonb)
  from public.rolls r
  where r.actor_id = (select auth.uid());
$$;

CREATE FUNCTION public.export_seats() RETURNS TABLE(campaign_id uuid, controller text, "position" integer, characters jsonb, character_id uuid)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select
    s.campaign_id,
    s.controller,
    s.position,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('id', sc.character_id, 'principal', sc.principal)
          order by sc.principal desc, sc.created_at, sc.character_id
        )
        from public.seat_characters sc
        where sc.seat_id = s.id
      ),
      '[]'::jsonb
    ),
    (select sc.character_id from public.seat_characters sc where sc.seat_id = s.id and sc.principal)
  from public.campaign_seats s
  where s.user_id = (select auth.uid())
  order by s.campaign_id, s.position;
$$;

CREATE FUNCTION public.fail_session_summary(p_campaign uuid, p_number integer, p_lease uuid, p_error text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.fail_turn_step(p_campaign uuid, p_lease uuid, p_error text, p_retryable boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states;
begin
  if p_error is null or p_error not in
    ('unavailable', 'timeout', 'invalid_reply', 'out_of_budget', 'no_board', 'not_configured')
  then
    raise exception 'not an error of a step' using errcode = '22023';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or p_lease is null or state.lease_id is distinct from p_lease then
    return null;
  end if;
  perform public.turn_record_failure(p_campaign, p_error, coalesce(p_retryable, false));
  select * into state from public.turn_states t where t.campaign_id = p_campaign;
  return jsonb_build_object(
    'round', state.round, 'phase', state.phase, 'gm_step', state.gm_step, 'attempts', state.attempts,
    'retry_at', state.retry_at, 'last_error', state.last_error
  );
end;
$$;

CREATE FUNCTION public.finish_session_notes(p_session uuid, p_lease uuid, p_text text, p_up_to bigint) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.session_notes n set
    text = p_text, up_to = p_up_to, lease_id = null, lease_until = null
  where n.session_id = p_session and n.lease_id = p_lease;
  return found;
end;
$$;

CREATE FUNCTION public.finish_session_summary(p_campaign uuid, p_number integer, p_lease uuid, p_summary text, p_summary_gm text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.finish_turn_step(p_campaign uuid, p_lease uuid, p_events jsonb, p_proposal uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states;
  events jsonb := coalesce(p_events, '[]'::jsonb);
  e jsonb;
  seat_position int;
  appended int := 0;
  mode text;
begin
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or p_lease is null or state.lease_id is distinct from p_lease then
    return null;
  end if;
  if jsonb_typeof(events) <> 'array' or jsonb_array_length(events) > 100 then
    raise exception 'the events of a step are a list of at most 100' using errcode = '22023';
  end if;
  if state.step_kind = 'close' and (jsonb_array_length(events) > 0 or p_proposal is not null) then
    raise exception 'a step that only passes the turn says nothing' using errcode = '22023';
  end if;
  if p_proposal is not null and (state.phase <> 'gm' or jsonb_array_length(events) > 0 or not exists (
    select 1 from public.gm_proposals g
    where g.id = p_proposal and g.campaign_id = p_campaign and g.status = 'pending'
  )) then
    raise exception 'a proposal is the whole answer of a step of the game master' using errcode = '22023';
  end if;

  for e in select x from jsonb_array_elements(events) x loop
    if jsonb_typeof(e) <> 'object'
      or e - 'actor_kind' - 'actor_seat_id' - 'kind' - 'visibility' - 'audience_user_id' - 'body' <> '{}'::jsonb
      or e ->> 'kind' not in ('narration', 'speech', 'roll')
      or (state.phase = 'gm' and (e ->> 'actor_kind' is distinct from 'ai_gm' or e ? 'actor_seat_id'))
      or (state.phase = 'companions' and (
        e ->> 'actor_kind' is distinct from 'companion'
        or e ->> 'actor_seat_id' is distinct from state.acting_seat_id::text
      ))
    then
      raise exception 'an event that is not of this step' using errcode = '22023';
    end if;
    perform public.append_game_event(
      p_campaign, e ->> 'actor_kind', null, (e ->> 'actor_seat_id')::uuid, e ->> 'kind',
      e ->> 'visibility', (e ->> 'audience_user_id')::uuid, e -> 'body', null
    );
    appended := appended + 1;
  end loop;

  mode := public.turn_step_mode(state);
  if mode = 'entering' then
    perform public.turn_release_step(p_campaign);
    perform public.combat_enter_turn(state.combat_id);
  elsif mode = 'gone' then
    perform public.turn_leave_to_players(p_campaign);
  elsif state.phase = 'gm' and p_proposal is not null then
    update public.turn_states set
      gm_step = 'review', proposal_id = p_proposal, attempts = 0, retry_at = null,
      last_error = null, busy_until = null, lease_id = null, step_combat_id = null, step_kind = null,
      updated_at = now()
    where campaign_id = p_campaign;
    if mode = 'inside' then
      insert into public.gm_combat_proposals (proposal_id) values (p_proposal);
    end if;
  elsif mode = 'inside' then
    perform public.combat_lock(state.combat_id);
    if state.step_kind = 'answer' then
      perform public.turn_mark_answered(p_campaign);
      perform public.combat_enter_turn(state.combat_id);
      perform public.combat_reopen_if_asked(p_campaign);
    elsif state.step_kind = 'close' then
      perform public.turn_release_step(p_campaign);
    else
      if state.step_kind = 'foe' then
        perform public.turn_mark_answered(p_campaign);
      end if;
      update public.combats set turn_done = true where id = state.combat_id;
      perform public.turn_release_step(p_campaign);
    end if;
  elsif state.phase = 'gm' then
    perform public.turn_enter_companions(p_campaign, state.answering_upto);
  else
    select s.position into seat_position from public.campaign_seats s where s.id = state.acting_seat_id;
    update public.turn_states set
      companion_after = coalesce(seat_position, companion_after), acting_seat_id = null,
      attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
      updated_at = now()
    where campaign_id = p_campaign;
    perform public.turn_continue(p_campaign);
  end if;

  select * into state from public.turn_states t where t.campaign_id = p_campaign;
  return jsonb_build_object(
    'round', state.round, 'phase', state.phase, 'gm_step', state.gm_step, 'appended', appended
  );
end;
$$;

CREATE FUNCTION public.fog_union(p_stored text, p_seen text) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare
  stored bytea;
  seen bytea := decode(p_seen, 'base64');
begin
  if p_stored is null then
    return p_seen;
  end if;
  stored := decode(p_stored, 'base64');
  if length(stored) <> length(seen) then
    return p_seen;
  end if;
  for i in 0 .. length(seen) - 1 loop
    seen := set_byte(seen, i, get_byte(seen, i) | get_byte(stored, i));
  end loop;
  return replace(encode(seen, 'base64'), E'\n', '');
end;
$$;

CREATE FUNCTION public.game_event_body_ok(p_kind text, p_body jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select coalesce(
    jsonb_typeof(p_body) = 'object' and case p_kind
      when 'message' then
        p_body - 'style' - 'text' - 'token_id' = '{}'::jsonb
        and p_body ->> 'style' in ('action', 'speech', 'ooc')
        and (not p_body ? 'token_id'
          or (p_body ->> 'token_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 2000
      when 'narration' then
        p_body - 'text' - 'speaker' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 4000
        and (not p_body ? 'speaker'
          or (jsonb_typeof(p_body -> 'speaker') = 'string'
            and pg_catalog.char_length(p_body ->> 'speaker') between 1 and 80))
      when 'roll' then
        p_body - 'roll_id' - 'spec' - 'purpose' - 'sealed' - 'hidden' - 'total' - 'success' = '{}'::jsonb
        and (p_body ->> 'roll_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and jsonb_typeof(p_body -> 'spec') = 'string'
        and pg_catalog.char_length(p_body ->> 'spec') between 1 and 64
        and jsonb_typeof(p_body -> 'purpose') = 'string'
        and pg_catalog.char_length(p_body ->> 'purpose') <= 80
        and jsonb_typeof(p_body -> 'sealed') = 'boolean'
        and (case when (p_body ->> 'sealed')::boolean
          then p_body ->> 'hidden' in ('gm', 'self')
            and not p_body ? 'total' and not p_body ? 'success'
          else not p_body ? 'hidden'
            and public.game_event_integer(p_body -> 'total')
            and p_body ? 'success' and jsonb_typeof(p_body -> 'success') in ('boolean', 'null')
          end)
      when 'roll_revealed' then
        p_body - 'roll_id' - 'total' - 'success' = '{}'::jsonb
        and (p_body ->> 'roll_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.game_event_integer(p_body -> 'total')
        and p_body ? 'success' and jsonb_typeof(p_body -> 'success') in ('boolean', 'null')
      when 'speech' then
        p_body - 'token_id' - 'name' - 'text' = '{}'::jsonb
        and (p_body ->> 'token_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and jsonb_typeof(p_body -> 'name') = 'string'
        and pg_catalog.char_length(p_body ->> 'name') between 1 and 80
        and jsonb_typeof(p_body -> 'text') = 'string'
        and pg_catalog.char_length(p_body ->> 'text') between 1 and 400
      when 'combat' then
        p_body - 'combat_id' - 'step' - 'round' - 'who' - 'group' - 'reason' - 'twin' = '{}'::jsonb
        and public.game_event_uuid_ok(p_body -> 'combat_id')
        and jsonb_typeof(p_body -> 'step') = 'string'
        and p_body ->> 'step' in ('start', 'round', 'turn', 'end')
        and public.game_event_int_between(p_body -> 'round', 1, 10000)
        and (not p_body ? 'who' or public.game_event_sig_ok(p_body -> 'who'))
        and (not p_body ? 'group' or public.game_event_int_between(p_body -> 'group', 1, 100))
        and (not p_body ? 'reason'
          or (jsonb_typeof(p_body -> 'reason') = 'string' and p_body ->> 'reason' in ('gm', 'no_foes')))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'combat_roll' then
        p_body - 'roll_id' - 'what' - 'who' - 'spec' - 'total' - 'natural' - 'label' - 'target' - 'against'
          - 'outcome' - 'range' - 'damage' - 'damage_type_id' - 'surprised' - 'group' - 'twin' = '{}'::jsonb
        and public.game_event_uuid_ok(p_body -> 'roll_id')
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in ('initiative', 'attack', 'save', 'death_save', 'check')
        and p_body ? 'who' and public.game_event_sig_ok(p_body -> 'who')
        and public.game_event_text_ok(p_body -> 'spec', 1, 64)
        and public.game_event_int_between(p_body -> 'total', -10000, 10000)
        and (not p_body ? 'natural' or public.game_event_int_between(p_body -> 'natural', 0, 1000))
        and (not p_body ? 'label' or public.game_event_text_ok(p_body -> 'label', 1, 80))
        and (not p_body ? 'target' or public.game_event_sig_ok(p_body -> 'target'))
        and (not p_body ? 'against' or public.game_event_int_between(p_body -> 'against', -100, 1000))
        and (not p_body ? 'outcome'
          or (jsonb_typeof(p_body -> 'outcome') = 'string'
            and p_body ->> 'outcome' in ('hit', 'miss', 'crit', 'success', 'failure')))
        and (not p_body ? 'range'
          or (jsonb_typeof(p_body -> 'range') = 'string' and p_body ->> 'range' in ('melee', 'ranged')))
        and (not p_body ? 'damage'
          or (
            jsonb_typeof(p_body -> 'damage') = 'object'
            and (p_body -> 'damage') - 'roll_id' - 'spec' - 'total' - 'damage_type_id' = '{}'::jsonb
            and public.game_event_uuid_ok(p_body -> 'damage' -> 'roll_id')
            and public.game_event_text_ok(p_body -> 'damage' -> 'spec', 1, 64)
            and public.game_event_int_between(p_body -> 'damage' -> 'total', -10000, 10000)
            and public.game_event_slug_ok(p_body -> 'damage' -> 'damage_type_id')
          ))
        and (not p_body ? 'damage_type_id' or public.game_event_slug_ok(p_body -> 'damage_type_id'))
        and (not p_body ? 'surprised' or jsonb_typeof(p_body -> 'surprised') = 'boolean')
        and (not p_body ? 'group' or public.game_event_int_between(p_body -> 'group', 1, 100))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'combat_effect' then
        p_body - 'what' - 'who' - 'by' - 'amount' - 'damage_type_id' - 'condition_id' - 'action_id' - 'twin'
          = '{}'::jsonb
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in (
          'damage', 'heal', 'down', 'dying', 'stable', 'dead', 'condition_on', 'condition_off', 'action'
        )
        and p_body ? 'who' and public.game_event_sig_ok(p_body -> 'who')
        and (not p_body ? 'by' or public.game_event_sig_ok(p_body -> 'by'))
        and (not p_body ? 'amount' or public.game_event_int_between(p_body -> 'amount', 0, 100000))
        and (not p_body ? 'damage_type_id' or public.game_event_slug_ok(p_body -> 'damage_type_id'))
        and (not p_body ? 'condition_id' or public.game_event_slug_ok(p_body -> 'condition_id'))
        and (not p_body ? 'action_id'
          or public.game_event_slug_ok(p_body -> 'action_id'))
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'combat_area' then
        p_body - 'who' - 'damage_type_id' - 'shape' - 'cells' - 'twin' = '{}'::jsonb
        and p_body ? 'who' and public.game_event_sig_ok(p_body -> 'who')
        and (not p_body ? 'damage_type_id' or public.game_event_slug_ok(p_body -> 'damage_type_id'))
        and jsonb_typeof(p_body -> 'shape') = 'string'
        and p_body ->> 'shape' in ('sphere', 'cone', 'line', 'cube')
        and public.game_event_cells_ok(p_body -> 'cells')
        and (not p_body ? 'twin' or public.game_event_uuid_ok(p_body -> 'twin'))
      when 'session' then
        p_body - 'step' - 'number' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'step') = 'string'
        and p_body ->> 'step' in ('start', 'end')
        and public.game_event_int_between(p_body -> 'number', 1, 100000)
      when 'gm_mode' then
        p_body - 'mode' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'mode') = 'string'
        and p_body ->> 'mode' in ('ia', 'copiloto', 'humano')
      when 'rest' then
        p_body - 'what' - 'day' - 'days' - 'who' - 'interrupted' - 'needs' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'what') = 'string'
        and p_body ->> 'what' in ('long', 'short', 'sleepless', 'spent')
        and (not p_body ? 'interrupted'
          or (p_body -> 'interrupted' = 'true'::jsonb and p_body ->> 'what' in ('long', 'short')))
        and (not p_body ? 'days'
          or (p_body ->> 'what' in ('long', 'sleepless') and not p_body ? 'interrupted'
            and public.game_event_int_between(p_body -> 'days', 2, 30)))
        and (not p_body ? 'needs'
          or (p_body ->> 'what' in ('long', 'sleepless') and public.game_event_needs_ok(p_body -> 'needs')))
        and public.game_event_int_between(p_body -> 'day', 1, 100000)
        and case when jsonb_typeof(p_body -> 'who') = 'array'
          then jsonb_array_length(p_body -> 'who') <= 100
            and not exists (
              select 1 from jsonb_array_elements(p_body -> 'who') w where not public.game_event_rested_ok(w)
            )
            and case when p_body ->> 'what' = 'spent'
              then jsonb_array_length(p_body -> 'who') = 1 and (p_body -> 'who' -> 0) ? 'die'
              else not exists (select 1 from jsonb_array_elements(p_body -> 'who') w where w ? 'die')
              end
          else false
          end
      when 'award' then
        p_body - 'who' - 'of' - 'what' - 'amount' = '{}'::jsonb
        and jsonb_typeof(p_body -> 'of') = 'string'
        and p_body ->> 'of' in ('coins', 'item', 'xp', 'spell', 'free-spell', 'slots', 'sorcery')
        and public.game_event_text_ok(p_body -> 'what', case when p_body ->> 'of' = 'xp' then 0 else 1 end, 200)
        and public.game_event_int_between(p_body -> 'amount', -1000000, 1000000)
        and p_body -> 'amount' <> '0'::jsonb
        and case when jsonb_typeof(p_body -> 'who') = 'array'
          then jsonb_array_length(p_body -> 'who') between 1 and 20
            and not exists (
              select 1 from jsonb_array_elements(p_body -> 'who') w where not public.game_event_text_ok(w, 1, 80)
            )
          else false
          end
      when 'map_wanted' then
        p_body - 'place_id' - 'companion_ids' = '{}'::jsonb
        and public.game_event_uuid_ok(p_body -> 'place_id')
        and (not p_body ? 'companion_ids'
          or case when jsonb_typeof(p_body -> 'companion_ids') = 'array'
            then jsonb_array_length(p_body -> 'companion_ids') between 1 and 50
              and not exists (
                select 1 from jsonb_array_elements(p_body -> 'companion_ids') as companion (id)
                where not public.game_event_uuid_ok(companion.id)
              )
            else false
          end)
      else false
    end,
    false
  );
$_$;

CREATE FUNCTION public.game_event_cells_ok(p_value jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_typeof(p_value) = 'array'
      and jsonb_array_length(p_value) between 1 and 1024
      and not exists (
        select 1 from jsonb_array_elements(p_value) c where not public.game_event_int_between(c, 0, 99999999)
      ),
    false
  );
$$;

CREATE FUNCTION public.game_event_int_between(p_value jsonb, p_min integer, p_max integer) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case
    when jsonb_typeof(p_value) = 'number'
      then (p_value #>> '{}')::numeric = pg_catalog.trunc((p_value #>> '{}')::numeric)
        and (p_value #>> '{}')::numeric between p_min and p_max
    else false
  end;
$$;

CREATE FUNCTION public.game_event_integer(p_value jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::numeric = pg_catalog.trunc((p_value #>> '{}')::numeric);
$$;

CREATE FUNCTION public.game_event_needs_ok(p_value jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_typeof(p_value) = 'object'
      and p_value - 'rations' - 'food_here' - 'water_near' = '{}'::jsonb
      and public.game_event_int_between(p_value -> 'rations', 0, 1000)
      and (not p_value ? 'food_here' or p_value -> 'food_here' = 'true'::jsonb)
      and (not p_value ? 'water_near' or p_value -> 'water_near' = 'true'::jsonb),
    false
  );
$$;

CREATE FUNCTION public.game_event_rested_ok(p_value jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_typeof(p_value) = 'object'
      and p_value - 'name' - 'hp' - 'exhaustion' - 'wakes' - 'die' - 'food' - 'water' - 'save' - 'sleep_save' - 'dies'
        = '{}'::jsonb
      and public.game_event_text_ok(p_value -> 'name', 1, 80)
      and (not p_value ? 'hp' or public.game_event_int_between(p_value -> 'hp', 0, 100000))
      and (not p_value ? 'exhaustion'
        or (jsonb_typeof(p_value -> 'exhaustion') = 'object'
          and (p_value -> 'exhaustion') - 'from' - 'to' = '{}'::jsonb
          and public.game_event_int_between(p_value -> 'exhaustion' -> 'from', 0, 6)
          and public.game_event_int_between(p_value -> 'exhaustion' -> 'to', 0, 6)))
      and (not p_value ? 'wakes' or p_value -> 'wakes' = 'true'::jsonb)
      and (not p_value ? 'die' or public.game_event_int_between(p_value -> 'die', 2, 100))
      and (not p_value ? 'food'
        or (jsonb_typeof(p_value -> 'food') = 'string' and p_value ->> 'food' in ('all', 'half', 'little', 'none')))
      and (not p_value ? 'water'
        or (jsonb_typeof(p_value -> 'water') = 'string' and p_value ->> 'water' in ('all', 'half', 'little', 'none')))
      and (not p_value ? 'save'
        or (jsonb_typeof(p_value -> 'save') = 'object'
          and (p_value -> 'save') - 'total' - 'dc' = '{}'::jsonb
          and public.game_event_int_between(p_value -> 'save' -> 'total', -10000, 10000)
          and public.game_event_int_between(p_value -> 'save' -> 'dc', 0, 100)))
      and (not p_value ? 'sleep_save'
        or (jsonb_typeof(p_value -> 'sleep_save') = 'object'
          and (p_value -> 'sleep_save') - 'total' - 'dc' = '{}'::jsonb
          and public.game_event_int_between(p_value -> 'sleep_save' -> 'total', -10000, 10000)
          and public.game_event_int_between(p_value -> 'sleep_save' -> 'dc', 0, 1000000)))
      and (not p_value ? 'dies' or p_value -> 'dies' = 'true'::jsonb),
    false
  );
$$;

CREATE FUNCTION public.game_event_sig_ok(p_value jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_typeof(p_value) = 'null'
      or (
        jsonb_typeof(p_value) = 'object'
        and p_value - 'token_id' - 'name' = '{}'::jsonb
        and public.game_event_uuid_ok(p_value -> 'token_id')
        and public.game_event_text_ok(p_value -> 'name', 1, 80)
      ),
    false
  );
$$;

CREATE FUNCTION public.game_event_slug_ok(p_value jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select coalesce(
    jsonb_typeof(p_value) = 'string'
      and (p_value #>> '{}') ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'
      and pg_catalog.char_length(p_value #>> '{}') <= 40,
    false
  );
$_$;

CREATE FUNCTION public.game_event_text_ok(p_value jsonb, p_min integer, p_max integer) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select coalesce(
    jsonb_typeof(p_value) = 'string' and pg_catalog.char_length(p_value #>> '{}') between p_min and p_max,
    false
  );
$$;

CREATE FUNCTION public.game_event_uuid_ok(p_value jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select coalesce(
    jsonb_typeof(p_value) = 'string'
      and (p_value #>> '{}') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
    false
  );
$_$;

CREATE FUNCTION public.game_events_append_only() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  -- A row leaves only when what it hangs from is already gone: the cascade of its campaign or of
  -- an account (its author's or its addressee's).
  if tg_op = 'DELETE'
    and (
      not exists (select 1 from public.campaigns c where c.id = old.campaign_id)
      or (old.actor_user_id is not null
        and not exists (select 1 from auth.users u where u.id = old.actor_user_id))
      or (old.audience_user_id is not null
        and not exists (select 1 from auth.users u where u.id = old.audience_user_id))
    )
  then
    return old;
  end if;
  raise exception 'the record of the game only grows' using errcode = '42501';
end;
$$;

CREATE FUNCTION public.game_session_gm_summary(p_campaign uuid, p_number integer) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table reads its summaries for the gm' using errcode = '42501';
  end if;
  return (
    select s.summary_gm from public.game_sessions s where s.campaign_id = p_campaign and s.number = p_number
  );
end;
$$;

CREATE TABLE public.game_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    number integer NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    from_seq bigint NOT NULL,
    to_seq bigint,
    summary text,
    summary_gm text,
    summary_state text DEFAULT 'none'::text NOT NULL,
    summary_error text,
    summary_by_hand boolean DEFAULT false NOT NULL,
    summary_lease_id uuid,
    summary_lease_until timestamp with time zone,
    CONSTRAINT game_sessions_check CHECK (((ended_at IS NULL) = (to_seq IS NULL))),
    CONSTRAINT game_sessions_check1 CHECK (((to_seq IS NULL) OR (to_seq >= from_seq))),
    CONSTRAINT game_sessions_check2 CHECK (((ended_at IS NOT NULL) OR (summary_state = 'none'::text))),
    CONSTRAINT game_sessions_from_seq_check CHECK ((from_seq >= 1)),
    CONSTRAINT game_sessions_number_check CHECK ((number >= 1)),
    CONSTRAINT game_sessions_summary_check CHECK ((char_length(summary) <= 8000)),
    CONSTRAINT game_sessions_summary_error_check CHECK (((summary_error IS NULL) OR ((summary_state = 'failed'::text) AND (summary_error = ANY (ARRAY['out_of_budget'::text, 'unavailable'::text, 'timeout'::text, 'invalid_reply'::text, 'not_configured'::text, 'too_long'::text]))))),
    CONSTRAINT game_sessions_summary_gm_check CHECK ((char_length(summary_gm) <= 8000)),
    CONSTRAINT game_sessions_summary_lease_check CHECK (((summary_lease_id IS NULL) = (summary_lease_until IS NULL))),
    CONSTRAINT game_sessions_summary_state_check CHECK ((summary_state = ANY (ARRAY['none'::text, 'pending'::text, 'ready'::text, 'failed'::text, 'empty'::text])))
);

CREATE FUNCTION public.game_session_json(p_session public.game_sessions) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'id', p_session.id, 'campaign_id', p_session.campaign_id, 'number', p_session.number,
    'started_at', p_session.started_at, 'ended_at', p_session.ended_at, 'from_seq', p_session.from_seq,
    'to_seq', p_session.to_seq, 'summary', p_session.summary, 'summary_state', p_session.summary_state,
    'summary_error', p_session.summary_error, 'summary_by_hand', p_session.summary_by_hand
  );
$$;

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.profiles (id, display_name) values (new.id, public.default_display_name());
  return new;
end;
$$;

CREATE FUNCTION public.heal_seat_character(p_seat uuid, p_character uuid, p_hit_points integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm heals who sits at the table' using errcode = '42501';
  end if;
  if p_hit_points is null or p_hit_points not between 1 and 9999
     or not exists (
       select 1 from public.seat_characters where seat_id = p_seat and character_id = p_character
     )
     or not public.arrives_fallen(seat.campaign_id, p_character) then
    raise exception 'only a character that came with no hit points is healed' using errcode = '22023';
  end if;
  perform public.character_set_hit_points(p_character, p_hit_points);
end;
$$;

CREATE FUNCTION public.homebrew_give(p_campaign uuid, p_character uuid, p_grant uuid, p_item jsonb, p_content text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists (
    select 1 from public.seat_characters sc
    join public.campaign_seats s on s.id = sc.seat_id
    where s.campaign_id = p_campaign and sc.character_id = p_character
  ) then
    raise exception 'the character does not play in the campaign' using errcode = '22023';
  end if;
  perform 1 from public.characters where id = p_character for update;
  -- A call that is tried again finds its ruling, even when the owner took the item in between: it is given once.
  if exists (
    select 1 from public.homebrew_rulings
    where campaign_id = p_campaign and character_id = p_character and item_id = p_item ->> 'id'
  ) then
    return;
  end if;
  if (select count(*) from public.homebrew_grants where character_id = p_character) >= 20 then
    raise exception 'the character has too many items to take' using errcode = '54000';
  end if;
  insert into public.homebrew_grants (id, campaign_id, character_id, item)
  values (p_grant, p_campaign, p_character, p_item);
  insert into public.homebrew_rulings (campaign_id, character_id, item_id, content, verdict)
  values (p_campaign, p_character, p_item ->> 'id', p_content, 'accepted');
end;
$$;

CREATE FUNCTION public.homebrew_grant(p_campaign uuid, p_character uuid, p_item jsonb, p_content text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a campaign gives items there' using errcode = '42501';
  end if;
  perform public.homebrew_give(p_campaign, p_character, gen_random_uuid(), p_item, p_content);
  -- The picture goes with the item, only when it is the giver's own.
  insert into public.homebrew_images (asset_id, character_id)
  select a.id, p_character
    from public.assets a
   where a.owner_id = (select auth.uid()) and a.kind = 'portrait' and a.status = 'ready'
     and a.id::text = p_item ->> 'imageAssetId'
  on conflict do nothing;
end;
$$;

CREATE FUNCTION public.homebrew_grant_close(p_grant uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  delete from public.homebrew_grants g
   using public.characters c
   where g.id = p_grant and c.id = g.character_id and c.owner_id = (select auth.uid());
$$;

CREATE FUNCTION public.homebrew_image_ids(p_items jsonb) RETURNS SETOF text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select item ->> 'imageAssetId'
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) item
   where item ->> 'imageAssetId' is not null;
$$;

CREATE FUNCTION public.homebrew_images_follow() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if tg_table_name = 'characters' then
    perform public.homebrew_images_sync(new.id);
  else
    perform public.homebrew_images_sync(old.character_id);
  end if;
  return null;
end;
$$;

CREATE FUNCTION public.homebrew_images_sync(p_character uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with named as (
    select public.homebrew_image_ids(c.data -> 'homebrew') as id
      from public.characters c where c.id = p_character
    union
    select public.homebrew_image_ids(jsonb_build_array(g.item))
      from public.homebrew_grants g where g.character_id = p_character
  ), dropped as (
    delete from public.homebrew_images i
     where i.character_id = p_character and i.asset_id::text not in (select id from named)
  )
  insert into public.homebrew_images (asset_id, character_id)
  select a.id, c.id
    from public.characters c
    join public.assets a on a.owner_id = c.owner_id and a.kind = 'portrait' and a.status = 'ready'
   where c.id = p_character and a.id::text in (select id from named)
  on conflict do nothing;
$$;

CREATE FUNCTION public.homebrew_rule(p_campaign uuid, p_character uuid, p_item text, p_content text, p_verdict text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a campaign decides on its homebrew items' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.seat_characters sc
    join public.campaign_seats s on s.id = sc.seat_id
    where s.campaign_id = p_campaign and sc.character_id = p_character
  ) then
    raise exception 'the character does not play in the campaign' using errcode = '22023';
  end if;
  insert into public.homebrew_rulings (campaign_id, character_id, item_id, content, verdict)
  values (p_campaign, p_character, p_item, p_content, p_verdict)
  on conflict (campaign_id, character_id, item_id) do update
    set content = excluded.content, verdict = excluded.verdict, decided_at = now();
end;
$$;

CREATE TABLE public.rolls (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    actor_token_id uuid,
    spec text NOT NULL,
    purpose text DEFAULT ''::text NOT NULL,
    outcome jsonb,
    total integer,
    success boolean,
    anim_seed bigint NOT NULL,
    visibility text DEFAULT 'public'::text NOT NULL,
    commitment text,
    source text DEFAULT 'server'::text NOT NULL,
    request_key uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    salt text,
    CONSTRAINT rolls_anim_seed_check CHECK (((anim_seed >= 0) AND (anim_seed <= '4294967295'::bigint))),
    CONSTRAINT rolls_commitment_check CHECK (((commitment IS NULL) OR (commitment ~ '^[0-9a-f]{64}$'::text))),
    CONSTRAINT rolls_outcome_check CHECK ((jsonb_typeof(outcome) = 'object'::text)),
    CONSTRAINT rolls_physical_check CHECK (((source <> 'physical'::text) OR ((visibility = 'public'::text) AND (anim_seed = 0)))),
    CONSTRAINT rolls_purpose_check CHECK ((char_length(purpose) <= 80)),
    CONSTRAINT rolls_salt_check CHECK ((salt ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT rolls_shape_check CHECK ((((visibility = 'public'::text) AND (commitment IS NULL) AND (salt IS NULL) AND (outcome IS NOT NULL) AND (total IS NOT NULL)) OR ((visibility <> 'public'::text) AND (commitment IS NOT NULL) AND (((outcome IS NULL) AND (total IS NULL) AND (success IS NULL) AND (salt IS NULL)) OR ((outcome IS NOT NULL) AND (total IS NOT NULL) AND (salt IS NOT NULL)))))),
    CONSTRAINT rolls_source_check CHECK ((source = ANY (ARRAY['server'::text, 'ai'::text, 'physical'::text]))),
    CONSTRAINT rolls_spec_check CHECK (((char_length(spec) >= 1) AND (char_length(spec) <= 64))),
    CONSTRAINT rolls_visibility_check CHECK ((visibility = ANY (ARRAY['public'::text, 'gm'::text, 'self'::text])))
);

CREATE FUNCTION public.insert_hidden_roll(p_roll jsonb, p_secret jsonb) RETURNS public.rolls
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved public.rolls;
begin
  insert into public.rolls
  select (jsonb_populate_record(null::public.rolls, p_roll)).*
  returning * into saved;
  insert into public.roll_secrets (roll_id, outcome, outcome_text, total, success, salt)
  values (
    saved.id,
    p_secret -> 'outcome',
    p_secret ->> 'outcome_text',
    (p_secret ->> 'total')::int,
    (p_secret ->> 'success')::boolean,
    p_secret ->> 'salt'
  );
  return saved;
end;
$$;

CREATE FUNCTION public.is_campaign_gm(c uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = c and user_id = (select auth.uid()) and role = 'gm'
  );
$$;

CREATE FUNCTION public.is_campaign_member(c uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = c and user_id = (select auth.uid())
  );
$$;

CREATE FUNCTION public.lasting_effect_ends() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  delete from public.lasting_effects l where l.token_id = new.id;
  return null;
end;
$$;

CREATE FUNCTION public.lasting_effect_keep(p_token uuid, p_effect jsonb) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform 1 from public.tokens t where t.id = p_token and 'concentrating' = any (t.conditions) for share;
  if not found then
    return false;
  end if;
  insert into public.lasting_effects (token_id, effect) values (p_token, p_effect)
  on conflict (token_id) do update set effect = excluded.effect;
  return true;
end;
$$;

CREATE FUNCTION public.lasting_effect_replaced() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  delete from public.lasting_effects l
  where l.token_id in (select t.id from public.tokens t where t.character_id = new.character_id);
  return null;
end;
$$;

CREATE FUNCTION public.leave_campaign(p_campaign uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.leave_seat(p_seat uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  uid uuid := (select auth.uid());
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or uid is null or seat.user_id is distinct from uid then
    raise exception 'only the person in a seat leaves it' using errcode = '42501';
  end if;
  update public.campaign_seats set user_id = null where id = p_seat;
  perform public.drop_seat_member(seat.campaign_id, uid);
end;
$$;

CREATE FUNCTION public.list_castable_characters(p_campaign uuid) RETURNS TABLE(seat_id uuid, character_id uuid, character_name text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table lists who can be cast' using errcode = '42501';
  end if;
  return query
  select
    s.id,
    ch.id,
    case when jsonb_typeof(ch.data -> 'name') = 'string' then ch.data ->> 'name' end
  from public.campaign_seats s
  join public.campaigns c on c.id = s.campaign_id
  join public.characters ch
    on ch.owner_id = case when s.controller = 'ai' then (select auth.uid()) else s.user_id end
    and ch.profile_id = c.profile_id
  where s.campaign_id = p_campaign
  order by s.position, ch.created_at, ch.id;
end;
$$;

CREATE FUNCTION public.list_my_campaigns() RETURNS TABLE(id uuid, title text, kind text, role text, member_count integer, created_at timestamp with time zone, ended boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select
    c.id,
    c.title,
    c.kind,
    me.role,
    (select count(*)::int from public.campaign_members m where m.campaign_id = c.id),
    c.created_at,
    c.ended_at is not null
  from public.campaign_members me
  join public.campaigns c on c.id = me.campaign_id
  where me.user_id = (select auth.uid())
  order by (c.kind = 'sandbox') desc, c.created_at desc, c.id;
$$;

CREATE FUNCTION public.list_seats(p_campaign uuid) RETURNS TABLE(id uuid, controller text, "position" integer, user_id uuid, display_name text, characters jsonb, is_me boolean, character_id uuid, character_name text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  is_gm boolean := public.is_campaign_gm(p_campaign);
begin
  if not public.is_campaign_member(p_campaign) then
    raise exception 'only the members of a table list its seats' using errcode = '42501';
  end if;
  return query
  select
    s.id,
    s.controller,
    s.position,
    s.user_id,
    p.display_name,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', sc.character_id,
            'name', case when jsonb_typeof(ch.data -> 'name') = 'string' then ch.data ->> 'name' end,
            'principal', sc.principal
          )
          || case
               when is_gm and public.arrives_fallen(p_campaign, sc.character_id) then '{"fallen":true}'::jsonb
               else '{}'::jsonb
             end
          order by sc.principal desc, sc.created_at, sc.character_id
        )
        from public.seat_characters sc
        join public.characters ch on ch.id = sc.character_id
        where sc.seat_id = s.id
      ),
      '[]'::jsonb
    ),
    coalesce(s.user_id = (select auth.uid()), false),
    pc.character_id,
    case when jsonb_typeof(pc.data -> 'name') = 'string' then pc.data ->> 'name' end
  from public.campaign_seats s
  left join public.profiles p on p.id = s.user_id
  left join lateral (
    select sc.character_id, ch.data
    from public.seat_characters sc
    join public.characters ch on ch.id = sc.character_id
    where sc.seat_id = s.id and sc.principal
  ) pc on true
  where s.campaign_id = p_campaign
  order by s.position;
end;
$$;

CREATE FUNCTION public.maps_limit() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.maps where id = new.id) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('maps:' || new.owner_id::text, 0));
  if (select count(*) from public.maps where owner_id = new.owner_id) >= 100 then
    raise exception 'map limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.maps_touch() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

CREATE FUNCTION public.my_campaign_ids() RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select campaign_id from public.campaign_members where user_id = (select auth.uid());
$$;

CREATE FUNCTION public.open_next_session(p_campaign uuid, p_actor_kind text, p_actor_user uuid) RETURNS public.game_sessions
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.party_character(p_character_id uuid) RETURNS TABLE(id uuid, profile_id text, schema_version integer, data jsonb, updated_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select c.id, c.profile_id, c.schema_version, c.data, c.updated_at
    from public.characters c
   where c.id = p_character_id
     and exists (
       select 1
         from public.seat_characters sc
         join public.campaign_seats s on s.id = sc.seat_id
        where sc.character_id = c.id and public.is_campaign_gm(s.campaign_id)
     );
$$;

CREATE FUNCTION public.pick_seat_character(p_seat uuid, p_character uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  uid uuid := (select auth.uid());
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or uid is null or seat.controller <> 'player' or seat.user_id is distinct from uid then
    raise exception 'only the person in a seat picks its character' using errcode = '42501';
  end if;
  delete from public.seat_characters
  where seat_id = p_seat and principal and character_id <> p_character;
  perform public.cast_seat_character(seat, uid, p_character);
  update public.seat_characters set principal = false
  where seat_id = p_seat and principal and character_id <> p_character;
  update public.seat_characters set principal = true
  where seat_id = p_seat and character_id = p_character;
end;
$$;

CREATE FUNCTION public.place_townsfolk_limit() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if (select count(*) from public.place_townsfolk p where p.campaign_id = new.campaign_id) >= 80 then
    raise exception 'too many places with people' using errcode = '23514';
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.release_seat(p_seat uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table releases its seats' using errcode = '42501';
  end if;
  if seat.controller <> 'player' then
    raise exception 'only a player seat is released' using errcode = '22023';
  end if;
  delete from public.campaign_invites where seat_id = p_seat and used_at is null;
  update public.campaign_seats set user_id = null where id = p_seat;
  if seat.user_id is not null then
    perform public.drop_seat_member(seat.campaign_id, seat.user_id);
  end if;
end;
$$;

CREATE FUNCTION public.remove_seat(p_seat uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table removes its seats' using errcode = '42501';
  end if;
  delete from public.campaign_seats where id = p_seat;
  if seat.user_id is not null then
    perform public.drop_seat_member(seat.campaign_id, seat.user_id);
  end if;
end;
$$;

CREATE FUNCTION public.reopen_campaign() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.campaigns c set ended_at = null where c.id = new.campaign_id and c.ended_at is not null;
  return null;
end;
$$;

CREATE FUNCTION public.rest_apply(p_campaign uuid, p_request_key uuid, p_day integer, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  boards_ jsonb := coalesce(p_boards, '[]'::jsonb);
  sheets jsonb := coalesce(p_sheets, '[]'::jsonb);
  wear jsonb := coalesce(p_wear, '[]'::jsonb);
  current_day int;
  days_ int := 1;
  mode_ text;
  sleep_ boolean;
  stack jsonb;
  kept jsonb;
  item text;
  amount int;
  left_ int;
  have int;
  b jsonb;
  s jsonb;
  w jsonb;
  found_version int;
  found_stamp timestamptz;
  moved_tokens boolean;
begin
  if p_request_key is null or p_day is null or jsonb_typeof(boards_) <> 'array' or jsonb_typeof(sheets) <> 'array'
    or jsonb_typeof(wear) <> 'array' or jsonb_typeof(p_event) <> 'object'
    or p_event - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'body' <> '{}'::jsonb
    or p_event ->> 'kind' is distinct from 'rest'
  then
    raise exception 'a rest has a key, a day, lists and its line' using errcode = '22023';
  end if;
  if p_event -> 'body' ? 'days' then
    if not public.game_event_int_between(p_event -> 'body' -> 'days', 2, 30) then
      raise exception 'a journey closes from 2 to 30 days' using errcode = '22023';
    end if;
    days_ := (p_event -> 'body' ->> 'days')::int;
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    return jsonb_build_object('applied', false, 'reason', 'combat_running');
  end if;
  insert into public.campaign_days (campaign_id) values (p_campaign) on conflict do nothing;
  select d.day, d.needs, d.sleep_saves into current_day, mode_, sleep_
  from public.campaign_days d where d.campaign_id = p_campaign for update;
  if current_day <> p_day then
    return jsonb_build_object('applied', false, 'reason', 'day_moved');
  end if;
  if mode_ = 'off' and (
    exists (select 1 from jsonb_array_elements(sheets) e where e ? 'take')
    or exists (
      select 1 from jsonb_array_elements(wear) e
      where e ?| array['days_without_food', 'hunger_levels', 'thirst_levels', 'empty_waterskins']
    )
  ) then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;
  if not sleep_ and exists (select 1 from jsonb_array_elements(wear) e where e ? 'sleepless_nights') then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;

  -- Boards first, then sheets, each in the order of their ids.
  if (select coalesce(array_agg(x.id order by x.id), '{}') from public.boards x where x.campaign_id = p_campaign)
    is distinct from (
      select coalesce(array_agg((e ->> 'id')::uuid order by (e ->> 'id')::uuid), '{}')
      from jsonb_array_elements(boards_) e
    )
  then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;
  for b in
    select e from jsonb_array_elements(boards_) e order by (e ->> 'id')::uuid
  loop
    if jsonb_typeof(b) <> 'object' or b - 'id' - 'version' - 'tokens' <> '{}'::jsonb
      or jsonb_typeof(b -> 'tokens') <> 'array'
    then
      raise exception 'a board of a rest is {id, version, tokens}' using errcode = '22023';
    end if;
    select x.version into found_version from public.boards x where x.id = (b ->> 'id')::uuid for update;
    if found_version <> (b ->> 'version')::int then
      return jsonb_build_object('applied', false, 'reason', 'stale');
    end if;
  end loop;
  for s in
    select e from jsonb_array_elements(sheets) e order by (e ->> 'character_id')::uuid
  loop
    if jsonb_typeof(s) <> 'object'
      or s - 'character_id' - 'updated_at' - 'current' - 'temporary' - 'take' <> '{}'::jsonb
      or (s ? 'take' and (
        jsonb_typeof(s -> 'take') <> 'object'
        or exists (
          select 1 from jsonb_each(s -> 'take') t
          where jsonb_typeof(t.value) <> 'number' or t.value::text !~ '^[1-9][0-9]{0,5}$'
        )))
    then
      raise exception 'a sheet of a rest is {character_id, updated_at, current, temporary, take}' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.tokens t join public.boards x on x.id = t.board_id
      where t.character_id = (s ->> 'character_id')::uuid and x.campaign_id = p_campaign
    ) then
      raise exception 'no such character at this table' using errcode = 'P0002';
    end if;
    select ch.updated_at into found_stamp from public.characters ch
    where ch.id = (s ->> 'character_id')::uuid for update;
    if found_stamp is null or found_stamp <> (s ->> 'updated_at')::timestamptz then
      return jsonb_build_object('applied', false, 'reason', 'stale');
    end if;
  end loop;

  for b in select e from jsonb_array_elements(boards_) e loop
    moved_tokens := jsonb_array_length(b -> 'tokens') > 0;
    perform public.combat_write_tokens((b ->> 'id')::uuid, b -> 'tokens');
    if moved_tokens then
      update public.boards set version = (b ->> 'version')::int + 1
      where id = (b ->> 'id')::uuid and version <> (b ->> 'version')::int + 1;
    end if;
  end loop;
  for s in select e from jsonb_array_elements(sheets) e loop
    if s ? 'current' or s ? 'temporary' then
      update public.characters ch set data = jsonb_set(
        jsonb_set(
          ch.data, '{hitPoints,current}',
          case when s ? 'current' then to_jsonb(greatest((s ->> 'current')::int, 0))
            else ch.data #> '{hitPoints,current}' end
        ),
        '{hitPoints,temporary}',
        case when s ? 'temporary' then to_jsonb(greatest((s ->> 'temporary')::int, 0))
          else coalesce(ch.data #> '{hitPoints,temporary}', '0'::jsonb) end
      )
      where ch.id = (s ->> 'character_id')::uuid and ch.data #> '{hitPoints,current}' is not null;
      if not found then
        raise exception 'that sheet has no hit points' using errcode = '22023';
      end if;
    end if;
    if s ? 'take' then
      for item, amount in select t.key, (t.value #>> '{}')::int from jsonb_each(s -> 'take') t loop
        select ch.data -> 'equipment' into stack from public.characters ch where ch.id = (s ->> 'character_id')::uuid;
        select coalesce(sum((e.value ->> 'quantity')::int), 0) into have
        from jsonb_array_elements(coalesce(stack, '[]'::jsonb)) e where e.value ->> 'itemId' = item;
        if have < amount then
          raise exception 'that sheet does not carry what the rest takes' using errcode = '22023';
        end if;
        kept := '[]'::jsonb;
        left_ := amount;
        for w in select e.value from jsonb_array_elements(stack) with ordinality e (value, n) order by e.n loop
          if w ->> 'itemId' = item and left_ > 0 then
            have := least(left_, (w ->> 'quantity')::int);
            left_ := left_ - have;
            if (w ->> 'quantity')::int > have then
              kept := kept || jsonb_build_array(jsonb_set(w, '{quantity}', to_jsonb((w ->> 'quantity')::int - have)));
            end if;
          else
            kept := kept || jsonb_build_array(w);
          end if;
        end loop;
        update public.characters ch set data = jsonb_set(ch.data, '{equipment}', kept)
        where ch.id = (s ->> 'character_id')::uuid;
      end loop;
    end if;
  end loop;
  for w in select e from jsonb_array_elements(wear) e loop
    if jsonb_typeof(w) <> 'object' or w - 'character_id' - 'spent_hit_dice' - 'days_without_food' - 'hunger_levels'
      - 'thirst_levels' - 'empty_waterskins' - 'sleepless_nights' <> '{}'::jsonb
    then
      raise exception 'the wear of a rest is {character_id, spent_hit_dice, and the counters of food, water and sleep}'
        using errcode = '22023';
    end if;
    insert into public.character_wear (
      character_id, spent_hit_dice, days_without_food, hunger_levels, thirst_levels, empty_waterskins, sleepless_nights
    )
    values (
      (w ->> 'character_id')::uuid, coalesce(w -> 'spent_hit_dice', '{}'::jsonb),
      coalesce((w ->> 'days_without_food')::int, 0), coalesce((w ->> 'hunger_levels')::int, 0),
      coalesce((w ->> 'thirst_levels')::int, 0), coalesce((w ->> 'empty_waterskins')::int, 0),
      coalesce((w ->> 'sleepless_nights')::int, 0)
    )
    on conflict (character_id) do update set
      spent_hit_dice = case when w ? 'spent_hit_dice' then excluded.spent_hit_dice else character_wear.spent_hit_dice end,
      days_without_food = case when w ? 'days_without_food' then excluded.days_without_food
        else character_wear.days_without_food end,
      hunger_levels = case when w ? 'hunger_levels' then excluded.hunger_levels else character_wear.hunger_levels end,
      thirst_levels = case when w ? 'thirst_levels' then excluded.thirst_levels else character_wear.thirst_levels end,
      empty_waterskins = case when w ? 'empty_waterskins' then excluded.empty_waterskins
        else character_wear.empty_waterskins end,
      sleepless_nights = case when w ? 'sleepless_nights' then excluded.sleepless_nights
        else character_wear.sleepless_nights end;
  end loop;

  perform public.append_game_event(
    p_campaign, p_event ->> 'actor_kind', (p_event ->> 'actor_user_id')::uuid, (p_event ->> 'actor_seat_id')::uuid,
    'rest', p_event ->> 'visibility', null, p_event -> 'body', p_request_key
  );
  update public.campaign_days set day = p_day + days_ where campaign_id = p_campaign;
  return jsonb_build_object('applied', true, 'day', p_day + days_);
end;
$_$;

CREATE FUNCTION public.rest_break(p_campaign uuid, p_request_key uuid, p_day integer, p_window jsonb, p_event jsonb, p_recovers jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  done jsonb := public.rest_short(p_campaign, p_request_key, p_day, p_window, p_event);
begin
  if (done ->> 'applied')::boolean then
    update public.character_wear w set spent_features = (
      select coalesce(jsonb_object_agg(f.key, f.value::int - back.uses), '{}'::jsonb)
      from jsonb_each_text(w.spent_features) f
      cross join lateral (
        select coalesce((p_recovers -> w.character_id::text ->> f.key)::int, 0) as uses
      ) back
      where f.value::int > back.uses
    )
    where w.spent_features <> '{}'::jsonb
      and w.character_id in (select e::uuid from jsonb_array_elements_text(p_window) e);
    update public.characters ch set data = case
      when (ch.data -> 'spentSlots') - 'pact' = '{}'::jsonb then ch.data - 'spentSlots'
      else ch.data #- '{spentSlots,pact}' end
    where ch.data -> 'spentSlots' ? 'pact'
      and ch.id in (select e::uuid from jsonb_array_elements_text(p_window) e);
  end if;
  return done;
end;
$$;

CREATE FUNCTION public.rest_long(p_campaign uuid, p_request_key uuid, p_day integer, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb, p_rested uuid[]) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  done jsonb := public.rest_apply(p_campaign, p_request_key, p_day, p_boards, p_sheets, p_wear, p_event);
begin
  if (done ->> 'applied')::boolean then
    update public.character_wear w set spent_features = '{}'::jsonb
    where w.character_id = any (p_rested) and w.spent_features <> '{}'::jsonb
      and w.character_id in (select (s ->> 'character_id')::uuid from jsonb_array_elements(p_sheets) s);
    update public.characters ch set data = ch.data - 'spentSlots'
    where ch.id = any (p_rested) and ch.data ? 'spentSlots'
      and ch.id in (select (s ->> 'character_id')::uuid from jsonb_array_elements(p_sheets) s);
    delete from public.character_concentration c
    where c.character_id = any (p_rested)
      and c.character_id in (select (s ->> 'character_id')::uuid from jsonb_array_elements(p_sheets) s);
  end if;
  return done;
end;
$$;

CREATE FUNCTION public.rest_needs(p_campaign uuid, p_mode text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  current_mode text;
begin
  if p_mode is null or p_mode not in ('off', 'count') then
    raise exception 'food and water are counted or they are not' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  insert into public.campaign_days (campaign_id) values (p_campaign) on conflict do nothing;
  select d.needs into current_mode from public.campaign_days d where d.campaign_id = p_campaign for update;
  if current_mode = p_mode then
    return jsonb_build_object('mode', p_mode);
  end if;
  update public.character_wear set
    days_without_food = 0,
    hunger_levels = 0,
    thirst_levels = 0,
    empty_waterskins = case when p_mode = 'count' then 0 else empty_waterskins end
  where character_id in (
    select t.character_id from public.tokens t join public.boards x on x.id = t.board_id
    where x.campaign_id = p_campaign and t.character_id is not null
  );
  update public.campaign_days set needs = p_mode where campaign_id = p_campaign;
  return jsonb_build_object('mode', p_mode);
end;
$$;

CREATE FUNCTION public.rest_short(p_campaign uuid, p_request_key uuid, p_day integer, p_window jsonb, p_event jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  current_day int;
  window_ uuid[];
begin
  if p_request_key is null or p_day is null or jsonb_typeof(p_window) is distinct from 'array'
    or jsonb_typeof(p_event) <> 'object'
    or p_event - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'body' <> '{}'::jsonb
    or p_event ->> 'kind' is distinct from 'rest'
  then
    raise exception 'a short rest has a key, a day, a window and its line' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    return jsonb_build_object('applied', false, 'reason', 'combat_running');
  end if;
  insert into public.campaign_days (campaign_id) values (p_campaign) on conflict do nothing;
  select d.day into current_day from public.campaign_days d where d.campaign_id = p_campaign for update;
  if current_day <> p_day then
    return jsonb_build_object('applied', false, 'reason', 'day_moved');
  end if;
  select coalesce(array_agg(distinct e::uuid), '{}'::uuid[]) into window_ from jsonb_array_elements_text(p_window) e;
  if exists (
    select 1 from unnest(window_) c
    where not exists (
      select 1 from public.tokens t join public.boards x on x.id = t.board_id
      where t.character_id = c and x.campaign_id = p_campaign
    )
  ) then
    raise exception 'no such character at this table' using errcode = 'P0002';
  end if;

  perform public.append_game_event(
    p_campaign, p_event ->> 'actor_kind', (p_event ->> 'actor_user_id')::uuid, (p_event ->> 'actor_seat_id')::uuid,
    'rest', p_event ->> 'visibility', null, p_event -> 'body', p_request_key
  );
  update public.campaign_days set short_rest = window_ where campaign_id = p_campaign;
  return jsonb_build_object('applied', true, 'day', p_day);
end;
$$;

CREATE FUNCTION public.rest_sleep(p_campaign uuid, p_on boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  current_on boolean;
begin
  if p_on is null then
    raise exception 'the save of a night without sleep is asked or it is not' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  insert into public.campaign_days (campaign_id) values (p_campaign) on conflict do nothing;
  select d.sleep_saves into current_on from public.campaign_days d where d.campaign_id = p_campaign for update;
  if current_on = p_on then
    return jsonb_build_object('on', p_on);
  end if;
  update public.character_wear set sleepless_nights = 0
  where character_id in (
    select t.character_id from public.tokens t join public.boards x on x.id = t.board_id
    where x.campaign_id = p_campaign and t.character_id is not null
  );
  update public.campaign_days set sleep_saves = p_on where campaign_id = p_campaign;
  return jsonb_build_object('on', p_on);
end;
$$;

CREATE FUNCTION public.rest_spend(p_campaign uuid, p_request_key uuid, p_character uuid, p_sides integer, p_limit integer, p_heal integer, p_max integer, p_event jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  hit_points int;
  spent_now int;
  gained int;
  body jsonb;
begin
  if p_request_key is null or p_character is null or p_sides is null or p_limit is null or p_heal is null
    or p_max is null or p_sides < 2 or p_limit < 0 or p_heal < 0 or p_max < 1 or jsonb_typeof(p_event) <> 'object'
    or p_event - 'actor_kind' - 'actor_user_id' - 'actor_seat_id' - 'kind' - 'visibility' - 'body' <> '{}'::jsonb
    or p_event ->> 'kind' is distinct from 'rest'
  then
    raise exception 'a spent hit die has a key, a character, a die, its limits and its line' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return jsonb_build_object('spent', false, 'reason', 'replayed');
  end if;
  perform 1 from public.campaign_days d
  where d.campaign_id = p_campaign and p_character = any (d.short_rest) for update;
  if not found then
    return jsonb_build_object('spent', false, 'reason', 'closed');
  end if;

  select (ch.data #>> '{hitPoints,current}')::int into hit_points from public.characters ch
  where ch.id = p_character for update;
  if hit_points is null then
    raise exception 'that sheet has no hit points' using errcode = '22023';
  end if;
  insert into public.character_wear (character_id) values (p_character) on conflict do nothing;
  select coalesce((w.spent_hit_dice ->> p_sides::text)::int, 0) into spent_now
  from public.character_wear w where w.character_id = p_character for update;
  if hit_points <= 0 or spent_now >= p_limit then
    return jsonb_build_object('spent', false, 'reason', 'unfit');
  end if;

  update public.character_wear set spent_hit_dice = jsonb_set(spent_hit_dice, array[p_sides::text], to_jsonb(spent_now + 1))
  where character_id = p_character;
  gained := least(p_heal, greatest(p_max - hit_points, 0));
  if gained > 0 then
    update public.characters set data = jsonb_set(data, '{hitPoints,current}', to_jsonb(hit_points + gained))
    where id = p_character;
  end if;
  body := case when gained > 0
    then jsonb_set(p_event -> 'body', '{who,0,hp}', to_jsonb(gained)) else p_event -> 'body' end;
  perform public.append_game_event(
    p_campaign, p_event ->> 'actor_kind', (p_event ->> 'actor_user_id')::uuid, (p_event ->> 'actor_seat_id')::uuid,
    'rest', p_event ->> 'visibility', null, body, p_request_key
  );
  -- Touching the window tells the table that the sheets changed.
  update public.campaign_days set short_rest = short_rest where campaign_id = p_campaign;
  return jsonb_build_object('spent', true, 'healed', gained);
end;
$$;

CREATE FUNCTION public.retry_turn(p_campaign uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states;
begin
  if p_campaign is null or not public.is_campaign_member(p_campaign) then
    raise exception 'only the members of a table retry its turn' using errcode = '42501';
  end if;
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null or state.phase <> 'players' or state.last_error is null then
    return false;
  end if;
  perform public.turn_start_round(
    p_campaign, (select auth.uid()),
    coalesce((select k.last_seq from public.game_event_counters k where k.campaign_id = p_campaign), 1)
  );
  return true;
end;
$$;

CREATE FUNCTION public.reveal_roll(p_roll_id uuid, p_user_id uuid) RETURNS public.rolls
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  found_roll public.rolls;
  secret public.roll_secrets;
begin
  select * into found_roll from public.rolls where id = p_roll_id for update;
  if not found or found_roll.visibility <> 'gm' or not exists (
    select 1 from public.campaign_members
    where campaign_id = found_roll.campaign_id and user_id = p_user_id and role = 'gm'
  ) then
    raise exception 'this roll cannot be revealed' using errcode = '42501';
  end if;
  if found_roll.outcome is not null then
    return found_roll;
  end if;
  select * into secret from public.roll_secrets where roll_id = found_roll.id;
  update public.rolls
    set outcome = secret.outcome, total = secret.total, success = secret.success, salt = secret.salt
    where id = found_roll.id
    returning * into found_roll;
  return found_roll;
end;
$$;

CREATE FUNCTION public.roll_commitment(p_id uuid, p_spec text, p_outcome_text text, p_salt text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select pg_catalog.encode(
    pg_catalog.sha256(
      public.roll_preimage_field('bedian.roll.v1')
      || public.roll_preimage_field(p_id::text)
      || public.roll_preimage_field(p_spec)
      || public.roll_preimage_field(p_outcome_text)
      || public.roll_preimage_field(p_salt)
    ),
    'hex'
  );
$$;

CREATE FUNCTION public.roll_preimage_field(p_text text) RETURNS bytea
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select pg_catalog.int4send(pg_catalog.octet_length(pg_catalog.convert_to(p_text, 'UTF8')))
    || pg_catalog.convert_to(p_text, 'UTF8');
$$;

CREATE FUNCTION public.roll_secrets_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'a roll secret cannot be rewritten' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.rolls r
    where r.id = new.roll_id
      and r.outcome is null
      and r.commitment = public.roll_commitment(r.id, r.spec, new.outcome_text, new.salt)
  ) then
    raise exception 'this secret does not belong to a sealed roll' using errcode = '42501';
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.roll_secrets_no_delete() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.rolls where id = old.roll_id) then
    raise exception 'a roll secret cannot be deleted on its own' using errcode = '42501';
  end if;
  return old;
end;
$$;

CREATE FUNCTION public.rolls_check_insert() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $_$
begin
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtextextended('rolls:actor:' || new.actor_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('rolls:campaign:' || new.campaign_id::text, 0));
  if not exists (
    select 1 from public.campaign_members
    where campaign_id = new.campaign_id and user_id = new.actor_id
  ) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if new.visibility = 'gm' and not exists (
    select 1 from public.campaign_members
    where campaign_id = new.campaign_id and user_id = new.actor_id and role = 'gm'
  ) then
    raise exception 'only a gm rolls for the gm' using errcode = '42501';
  end if;
  if new.source = 'physical' then
    -- The share lock waits for a running set_physical_dice, so a roll cannot slip in after the option goes off.
    if not coalesce(
      (select allow_physical_dice from public.campaigns where id = new.campaign_id for share), false
    ) then
      raise exception 'this table does not allow physical dice' using errcode = '42501';
    end if;
    if jsonb_typeof(new.outcome -> 'dice') is distinct from 'array'
      or jsonb_array_length(new.outcome -> 'dice') not between 1 and 100
      or exists (
        select 1 from jsonb_array_elements(new.outcome -> 'dice') as die
        where case
          when jsonb_typeof(die -> 'value') = 'number' and jsonb_typeof(die -> 'sides') = 'number'
            and (die ->> 'value') ~ '^[0-9]{1,4}$' and (die ->> 'sides') ~ '^[0-9]{1,4}$'
            then (die ->> 'value')::int not between 1 and (die ->> 'sides')::int
          else true
        end
      )
    then
      raise exception 'a die shows a face it does not have' using errcode = '23514';
    end if;
  end if;
  if (
    select count(*) from public.rolls
    where actor_id = new.actor_id and created_at > now() - interval '1 minute'
  ) >= 60 then
    raise exception 'too many rolls per minute' using errcode = '53400';
  end if;
  if (
    select count(*) from public.rolls
    where actor_id = new.actor_id and created_at > now() - interval '1 day'
  ) >= 2000 then
    raise exception 'too many rolls per day' using errcode = '53400';
  end if;
  if (select count(*) from public.rolls where campaign_id = new.campaign_id) >= 50000 then
    raise exception 'roll limit reached' using errcode = '54000';
  end if;
  return new;
end;
$_$;

CREATE FUNCTION public.rolls_immutable() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  frozen constant text[] := array['outcome', 'total', 'success', 'salt'];
begin
  if old.outcome is not null then
    if old.visibility <> 'public' and to_jsonb(new) = to_jsonb(old) then
      return new;
    end if;
    raise exception 'a roll cannot be rewritten' using errcode = '42501';
  end if;
  if old.visibility = 'gm'
    and (to_jsonb(new) - frozen) = (to_jsonb(old) - frozen)
    and exists (
      select 1 from public.roll_secrets s
      where s.roll_id = old.id
        and s.outcome = new.outcome
        and s.total = new.total
        and s.success is not distinct from new.success
        and s.salt = new.salt
    )
  then
    return new;
  end if;
  raise exception 'a roll cannot be rewritten' using errcode = '42501';
end;
$$;

CREATE FUNCTION public.rolls_no_delete() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.campaigns where id = old.campaign_id)
    and exists (select 1 from auth.users where id = old.actor_id)
  then
    raise exception 'a roll cannot be deleted on its own' using errcode = '42501';
  end if;
  return old;
end;
$$;

CREATE FUNCTION public.rolls_no_truncate() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  raise exception 'rolls cannot be truncated' using errcode = '42501';
end;
$$;

CREATE FUNCTION public.runs_character_table(p_character uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1
      from public.seat_characters sc
      join public.campaign_seats s on s.id = sc.seat_id
     where sc.character_id = p_character and public.is_campaign_gm(s.campaign_id)
  );
$$;

CREATE FUNCTION public.session_close_idle(p_campaign uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.session_end(p_campaign uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  caller uuid := (select auth.uid());
  open_ public.game_sessions;
  line jsonb;
begin
  if caller is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table runs its sessions' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  select * into open_ from public.game_sessions s where s.campaign_id = p_campaign and s.ended_at is null;
  if not found then
    return jsonb_build_object('changed', false, 'session', null);
  end if;
  line := public.append_game_event(
    p_campaign, 'person', caller, null, 'session', 'all', null,
    jsonb_build_object('step', 'end', 'number', open_.number), null
  );
  update public.game_sessions s set
    ended_at = now(), to_seq = (line ->> 'seq')::bigint, summary_state = 'pending'
  where s.id = open_.id
  returning * into open_;
  return jsonb_build_object('changed', true, 'session', public.game_session_json(open_));
end;
$$;

CREATE FUNCTION public.session_resume(p_campaign uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.session_start(p_campaign uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.session_summary_edit(p_campaign uuid, p_number integer, p_summary text, p_summary_gm text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.session_summary_lines(p_campaign uuid, p_from bigint, p_to bigint, p_reader text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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
        'author', coalesce((
          select c.data ->> 'name'
          from public.tokens t
          join public.boards b on b.id = t.board_id and b.campaign_id = e.campaign_id
          join public.characters c on c.id = t.character_id
          where e.kind = 'message' and t.id = (e.body ->> 'token_id')::uuid
        ), (
          select c.data ->> 'name'
          from public.campaign_seats s
          join public.seat_characters sc on sc.seat_id = s.id and sc.principal
          join public.characters c on c.id = sc.character_id
          where s.campaign_id = e.campaign_id
            and (s.id = e.actor_seat_id or (e.actor_user_id is not null and s.user_id = e.actor_user_id))
          limit 1
        )),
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

CREATE FUNCTION public.set_campaign_settings(p_campaign uuid, p_play_mode text, p_gm_mode text, p_lines text[], p_veils text[], p_romance boolean, p_distance_unit text DEFAULT NULL::text, p_reply_length text DEFAULT NULL::text, p_bar_colors text[] DEFAULT NULL::text[]) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  stored jsonb;
  before_mode text;
begin
  if p_play_mode is null or p_gm_mode is null or p_lines is null or p_veils is null
    or p_romance is null or not public.is_campaign_gm(p_campaign)
  then
    raise exception 'only the gm of a table changes its settings' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  select c.gm_mode into before_mode from public.campaigns c where c.id = p_campaign;
  update public.campaigns set
    play_mode = p_play_mode,
    gm_mode = p_gm_mode,
    lines = public.clean_table_list(p_lines),
    veils = public.clean_table_list(p_veils),
    romance = p_romance,
    distance_unit = coalesce(p_distance_unit, distance_unit),
    reply_length = coalesce(p_reply_length, reply_length),
    bar_colors = coalesce(p_bar_colors, bar_colors)
  where id = p_campaign
  returning jsonb_build_object(
    'play_mode', play_mode, 'gm_mode', gm_mode, 'lines', lines, 'veils', veils, 'romance', romance,
    'distance_unit', distance_unit, 'reply_length', reply_length, 'bar_colors', bar_colors
  ) into stored;
  if before_mode is distinct from p_gm_mode then
    perform public.append_game_event(
      p_campaign, 'person', (select auth.uid()), null, 'gm_mode', 'all', null,
      jsonb_build_object('mode', p_gm_mode), null
    );
  end if;
  return stored;
end;
$$;

CREATE FUNCTION public.set_character_portrait(p_character uuid, p_asset uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists (
    select 1 from public.characters c
     where c.id = p_character
       and (c.owner_id = (select auth.uid()) or public.runs_character_table(c.id))
  ) then
    raise exception 'only the owner of a character or the game master of its table sets its portrait'
      using errcode = '42501';
  end if;
  if p_asset is not null and not exists (
    select 1 from public.assets a
     where a.id = p_asset and a.owner_id = (select auth.uid()) and a.kind = 'portrait' and a.status = 'ready'
  ) then
    raise exception 'a portrait is a file of your own, of kind portrait, already confirmed'
      using errcode = '22023';
  end if;
  update public.characters set portrait_asset_id = p_asset where id = p_character;
end;
$$;

CREATE FUNCTION public.set_physical_dice(p_campaign uuid, p_enabled boolean) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_enabled is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table changes its dice' using errcode = '42501';
  end if;
  update public.campaigns set allow_physical_dice = p_enabled where id = p_campaign;
  return p_enabled;
end;
$$;

CREATE FUNCTION public.set_principal_character(p_seat uuid, p_character uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  seat public.campaign_seats;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table casts its seats' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.seat_characters where seat_id = p_seat and character_id = p_character
  ) then
    raise exception 'the character does not play in this seat' using errcode = '22023';
  end if;
  update public.seat_characters set principal = false where seat_id = p_seat and principal;
  update public.seat_characters set principal = true
  where seat_id = p_seat and character_id = p_character;
end;
$$;

CREATE FUNCTION public.table_die_colors(p_campaign uuid) RETURNS TABLE(user_id uuid, die_color text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select m.user_id, p.die_color
  from public.campaign_members m
  join public.profiles p on p.id = m.user_id
  where m.campaign_id = p_campaign
    and p.die_color is not null
    and exists (
      select 1 from public.campaign_members me
      where me.campaign_id = p_campaign and me.user_id = (select auth.uid())
    );
$$;

CREATE FUNCTION public.table_notice(p_campaign uuid, p_kind text, p_subject uuid, p_version bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.table_notice_active_board() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.table_notice(new.id, 'boards', new.id, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_board() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.table_notice_board_gone() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  delete from public.table_notices
    where campaign_id = old.campaign_id and kind = 'board' and subject = old.id;
  perform public.table_notice(old.campaign_id, 'boards', old.campaign_id, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_castings() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid;
begin
  select s.campaign_id into campaign
    from public.campaign_seats s where s.id = coalesce(new.seat_id, old.seat_id);
  perform public.table_notice(campaign, 'seats', campaign, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_combat() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid := coalesce(new.campaign_id, old.campaign_id);
begin
  perform public.table_notice(campaign, 'combat', campaign, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_days() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.table_notice(new.campaign_id, 'days', new.campaign_id, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_events() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.table_notice(new.campaign_id, 'events', new.campaign_id, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_rolls() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.table_notice(new.campaign_id, 'rolls', new.campaign_id, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_seats() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  campaign uuid := coalesce(new.campaign_id, old.campaign_id);
begin
  perform public.table_notice(campaign, 'seats', campaign, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_sessions() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.table_notice(new.campaign_id, 'sessions', new.campaign_id, 1);
  return null;
end;
$$;

CREATE FUNCTION public.table_notice_turn() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.table_notice(new.campaign_id, 'turn', new.campaign_id, 1);
  return null;
end;
$$;

CREATE FUNCTION public.take_seat(p_seat uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

CREATE FUNCTION public.token_bars_valid(p_bars jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $_$
declare
  bar jsonb;
begin
  if jsonb_typeof(p_bars) is distinct from 'array' or jsonb_array_length(p_bars) <> 3 then
    return false;
  end if;
  for bar in select value from jsonb_array_elements(p_bars) loop
    continue when jsonb_typeof(bar) = 'null';
    if jsonb_typeof(bar) <> 'object'
      or (select count(*) from jsonb_object_keys(bar)) <> 5
      or jsonb_typeof(bar -> 'name') is distinct from 'string'
      or jsonb_typeof(bar -> 'shown') is distinct from 'boolean'
      or jsonb_typeof(bar -> 'current') is distinct from 'number'
      or jsonb_typeof(bar -> 'max') is distinct from 'number'
      or jsonb_typeof(bar -> 'extra') is distinct from 'number'
      or char_length(bar ->> 'name') not between 1 and 20
      or (bar ->> 'name') <> btrim(bar ->> 'name')
      or (bar ->> 'current') !~ '^[0-9]{1,4}$'
      or (bar ->> 'max') !~ '^[0-9]{1,4}$'
      or (bar ->> 'extra') !~ '^[0-9]{1,4}$'
    then
      return false;
    end if;
    if (bar ->> 'max')::int < 1 or (bar ->> 'current')::int > (bar ->> 'max')::int then
      return false;
    end if;
  end loop;
  return true;
end;
$_$;

CREATE FUNCTION public.token_conditions_valid(p_conditions text[]) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $_$
declare
  condition text;
begin
  if cardinality(p_conditions) > 16 or array_ndims(p_conditions) > 1 then
    return false;
  end if;
  foreach condition in array p_conditions loop
    if condition is null or condition !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(condition) > 40 then
      return false;
    end if;
  end loop;
  return true;
end;
$_$;

CREATE FUNCTION public.tokens_limit() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  perform pg_advisory_xact_lock(hashtextextended('tokens:' || new.board_id::text, 0));
  if (select count(*) from public.tokens where board_id = new.board_id) >= 300 then
    raise exception 'token limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.tokens_remove_copies() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  delete from public.tokens t
   using public.token_secrets s
   where s.token_id = t.id and s.copy_of = old.id;
  return old;
end;
$$;

CREATE FUNCTION public.tokens_touch_board() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.boards set version = version + 1 where id = coalesce(new.board_id, old.board_id);
  return null;
end;
$$;

CREATE FUNCTION public.turn_continue(p_campaign uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
begin
  if (public.turn_next_companion(p_campaign, state.companion_after)).id is null then
    perform public.turn_settle(p_campaign);
  end if;
end;
$$;

CREATE FUNCTION public.turn_enter_companions(p_campaign uuid, p_answered bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.turn_state_lock(p_campaign);
  update public.turn_states set
    phase = 'companions', gm_step = null, proposal_id = null,
    answered_seq = greatest(answered_seq, p_answered),
    companion_after = null, acting_seat_id = null, attempts = 0, retry_at = null,
    last_error = null, busy_until = null, lease_id = null, answering_upto = null, updated_at = now()
  where campaign_id = p_campaign;
  perform public.turn_continue(p_campaign);
end;
$$;

CREATE FUNCTION public.turn_leave_to_players(p_campaign uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.turn_states set
    phase = 'players', gm_step = null, proposal_id = null, companion_after = null, acting_seat_id = null,
    attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null, answering_upto = null,
    step_combat_id = null, step_kind = null, updated_at = now()
  where campaign_id = p_campaign;
$$;

CREATE FUNCTION public.turn_mark_answered(p_campaign uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.turn_states set
    answered_seq = greatest(answered_seq, coalesce(answering_upto, 0)), updated_at = now()
  where campaign_id = p_campaign;
$$;

CREATE FUNCTION public.turn_next_companion(p_campaign uuid, p_after integer) RETURNS public.campaign_seats
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select s.* from public.campaign_seats s
  where s.campaign_id = p_campaign and s.controller = 'ai' and s.position > coalesce(p_after, 0)
    and exists (select 1 from public.seat_characters sc where sc.seat_id = s.id)
  order by s.position
  limit 1;
$$;

CREATE FUNCTION public.turn_open(p_campaign uuid, p_user uuid, p_seq bigint) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
begin
  if state.campaign_id is null or state.phase <> 'players' then
    return false;
  end if;
  if state.combat_id is not null and not public.combat_turn_user_acts(p_campaign, p_user) then
    return false;
  end if;
  perform public.turn_start_round(p_campaign, p_user, p_seq);
  return true;
end;
$$;

CREATE FUNCTION public.turn_open_on_action() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.actor_kind = 'person'
    and public.turn_opens_round(new.campaign_id, new.actor_user_id, new.kind, new.body)
  then
    perform public.turn_open(new.campaign_id, new.actor_user_id, new.seq);
  end if;
  return null;
end;
$$;

CREATE FUNCTION public.turn_opens_round(p_campaign uuid, p_user uuid, p_kind text, p_body jsonb) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select p_kind = 'message'
    and p_body ->> 'style' in ('action', 'speech')
    and case
      when exists (select 1 from public.combats k where k.campaign_id = p_campaign)
        then public.combat_turn_user_acts(p_campaign, p_user)
      else
        exists (select 1 from public.campaigns c where c.id = p_campaign and c.gm_mode = 'ia')
        or not exists (
          select 1 from public.campaign_members m
          where m.campaign_id = p_campaign and m.user_id = p_user and m.role = 'gm'
        )
    end;
$$;

CREATE FUNCTION public.turn_record_failure(p_campaign uuid, p_error text, p_retryable boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  failed int := state.attempts + 1;
  skipped int;
  mode text := public.turn_step_mode(state);
  again boolean := p_retryable and p_error not in ('out_of_budget', 'no_board', 'not_configured') and failed < 3;
begin
  if mode = 'entering' then
    perform public.turn_release_step(p_campaign);
    perform public.combat_enter_turn(state.combat_id);
  elsif mode = 'gone' then
    perform public.turn_leave_to_players(p_campaign);
  elsif mode = 'inside' and state.step_kind = 'close' then
    perform public.turn_release_step(p_campaign);
  elsif mode = 'inside' and again then
    update public.turn_states set
      attempts = failed, last_error = p_error,
      retry_at = now() + case failed when 1 then interval '10 seconds' else interval '30 seconds' end,
      busy_until = null, lease_id = null, step_combat_id = null, step_kind = null,
      answering_upto = case when state.phase = 'gm' then null else state.answering_upto end,
      updated_at = now()
    where campaign_id = p_campaign;
  elsif mode = 'inside' and state.step_kind = 'answer' then
    perform public.combat_enter_turn(state.combat_id);
    update public.turn_states set last_error = p_error where campaign_id = p_campaign;
  elsif mode = 'inside' then
    perform public.combat_lock(state.combat_id);
    update public.combats set turn_done = true where id = state.combat_id;
    perform public.turn_release_step(p_campaign);
  elsif again then
    update public.turn_states set
      attempts = failed, last_error = p_error,
      retry_at = now() + case failed when 1 then interval '10 seconds' else interval '30 seconds' end,
      busy_until = null, lease_id = null,
      answering_upto = case when state.phase = 'gm' then null else state.answering_upto end,
      updated_at = now()
    where campaign_id = p_campaign;
  elsif state.phase = 'gm' then
    update public.turn_states set
      phase = 'players', gm_step = null, proposal_id = null, last_error = p_error, attempts = 0,
      retry_at = null, busy_until = null, lease_id = null, answering_upto = null, updated_at = now()
    where campaign_id = p_campaign;
  else
    select coalesce(
      (select s.position from public.campaign_seats s where s.id = state.acting_seat_id),
      (public.turn_next_companion(p_campaign, state.companion_after)).position
    ) into skipped;
    update public.turn_states set
      companion_after = coalesce(skipped, state.companion_after), acting_seat_id = null,
      attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
      updated_at = now()
    where campaign_id = p_campaign;
    perform public.turn_continue(p_campaign);
  end if;
end;
$$;

CREATE FUNCTION public.turn_release_step(p_campaign uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.turn_states set
    attempts = 0, retry_at = null, last_error = null, busy_until = null, lease_id = null,
    step_combat_id = null, step_kind = null, updated_at = now()
  where campaign_id = p_campaign;
$$;

CREATE FUNCTION public.turn_settle(p_campaign uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  pending record;
begin
  if state.campaign_id is null or state.phase <> 'companions' then
    return;
  end if;
  select e.seq, e.actor_user_id into pending
  from public.game_events e
  where e.campaign_id = p_campaign and e.seq > state.answered_seq and e.actor_kind = 'person'
    and public.turn_opens_round(p_campaign, e.actor_user_id, e.kind, e.body)
  order by e.seq
  limit 1;
  if found then
    perform public.turn_start_round(p_campaign, pending.actor_user_id, pending.seq);
  else
    update public.turn_states set
      phase = 'players', gm_step = null, proposal_id = null, companion_after = null,
      acting_seat_id = null, attempts = 0, retry_at = null, last_error = null,
      busy_until = null, lease_id = null, answering_upto = null, updated_at = now()
    where campaign_id = p_campaign;
  end if;
end;
$$;

CREATE FUNCTION public.turn_start_round(p_campaign uuid, p_user uuid, p_seq bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.turn_state_lock(p_campaign);
  update public.turn_states t set
    round = t.round + 1,
    phase = 'gm',
    gm_step = case when c.gm_mode = 'humano' then 'person' else 'ai' end,
    proposal_id = null,
    opened_by = p_user,
    opened_seq = p_seq,
    answering_upto = null,
    companion_after = null,
    acting_seat_id = null,
    attempts = 0,
    retry_at = null,
    last_error = null,
    busy_until = null,
    lease_id = null,
    updated_at = now()
  from public.campaigns c
  where t.campaign_id = p_campaign and c.id = p_campaign;
end;
$$;

CREATE FUNCTION public.turn_state_lock(p_campaign uuid) RETURNS public.turn_states
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  state public.turn_states;
begin
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || p_campaign::text, 0));
  insert into public.turn_states (campaign_id)
  select c.id from public.campaigns c where c.id = p_campaign
  on conflict do nothing;
  select * into state from public.turn_states t where t.campaign_id = p_campaign for update;
  return state;
end;
$$;

CREATE FUNCTION public.turn_step_mode(p_state public.turn_states) RETURNS text
    LANGUAGE sql IMMUTABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case
    when p_state.combat_id is not null and p_state.step_combat_id is distinct from p_state.combat_id then 'entering'
    when p_state.combat_id is not null then 'inside'
    when p_state.step_combat_id is not null then 'gone'
    else 'plain'
  end;
$$;

CREATE FUNCTION public.unassign_seat_character(p_seat uuid, p_character uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  seat public.campaign_seats;
  was_principal boolean;
begin
  select * into seat from public.campaign_seats where id = p_seat for update;
  if not found or not public.is_campaign_gm(seat.campaign_id) then
    raise exception 'only the gm of a table casts its seats' using errcode = '42501';
  end if;
  delete from public.seat_characters where seat_id = p_seat and character_id = p_character
  returning principal into was_principal;
  if was_principal then
    update public.seat_characters set principal = true
    where seat_id = p_seat
      and character_id = (
        select character_id from public.seat_characters
        where seat_id = p_seat order by created_at, character_id limit 1
      );
  end if;
end;
$$;

CREATE TABLE public.ai_calls (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    campaign_id uuid,
    role text NOT NULL,
    model text NOT NULL,
    input_tokens integer NOT NULL,
    output_tokens integer NOT NULL,
    cache_read_tokens integer DEFAULT 0 NOT NULL,
    cache_write_tokens integer DEFAULT 0 NOT NULL,
    cost_microusd bigint NOT NULL,
    duration_ms integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    estimated boolean DEFAULT false NOT NULL,
    CONSTRAINT ai_calls_cache_read_tokens_check CHECK ((cache_read_tokens >= 0)),
    CONSTRAINT ai_calls_cache_write_tokens_check CHECK ((cache_write_tokens >= 0)),
    CONSTRAINT ai_calls_cost_microusd_check CHECK ((cost_microusd >= 0)),
    CONSTRAINT ai_calls_duration_ms_check CHECK ((duration_ms >= 0)),
    CONSTRAINT ai_calls_input_tokens_check CHECK ((input_tokens >= 0)),
    CONSTRAINT ai_calls_model_check CHECK (((length(model) >= 1) AND (length(model) <= 100))),
    CONSTRAINT ai_calls_output_tokens_check CHECK ((output_tokens >= 0)),
    CONSTRAINT ai_calls_role_check CHECK ((role = ANY (ARRAY['gm'::text, 'companion'::text, 'tool'::text])))
);

CREATE TABLE public.assets (
    id uuid NOT NULL,
    owner_id uuid NOT NULL,
    key text NOT NULL,
    kind text NOT NULL,
    bytes integer NOT NULL,
    width integer NOT NULL,
    height integer NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT assets_bytes_check CHECK ((bytes > 0)),
    CONSTRAINT assets_check CHECK (((key = (((('u/'::text || (owner_id)::text) || '/'::text) || (id)::text) || '.webp'::text)) OR (key = (((('u/'::text || (owner_id)::text) || '/'::text) || (id)::text) || '.jpg'::text)))),
    CONSTRAINT assets_check1 CHECK ((((kind = 'image'::text) AND (bytes <= 600000)) OR ((kind = 'portrait'::text) AND (bytes <= 60000)))),
    CONSTRAINT assets_height_check CHECK (((height >= 1) AND (height <= 2560))),
    CONSTRAINT assets_kind_check CHECK ((kind = ANY (ARRAY['image'::text, 'portrait'::text]))),
    CONSTRAINT assets_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'ready'::text]))),
    CONSTRAINT assets_width_check CHECK (((width >= 1) AND (width <= 2560)))
);

CREATE TABLE public.board_secret_marks (
    board_id uuid NOT NULL,
    zone_id text NOT NULL,
    token_id uuid NOT NULL,
    score integer,
    dc integer,
    found boolean GENERATED ALWAYS AS ((score >= dc)) STORED,
    how text DEFAULT 'passive'::text NOT NULL,
    noticed_at timestamp with time zone DEFAULT now() NOT NULL,
    cells integer[],
    CONSTRAINT board_secret_marks_cells_check CHECK (((cardinality(cells) >= 1) AND (cardinality(cells) <= 16))),
    CONSTRAINT board_secret_marks_dc_check CHECK (((dc >= 1) AND (dc <= 30))),
    CONSTRAINT board_secret_marks_how_check CHECK ((how = ANY (ARRAY['passive'::text, 'search'::text, 'gm'::text, 'step'::text]))),
    CONSTRAINT board_secret_marks_score_check CHECK (((score >= '-100'::integer) AND (score <= 100))),
    CONSTRAINT board_secret_marks_step_check CHECK (((how = 'step'::text) = ((score IS NULL) AND (dc IS NULL)))),
    CONSTRAINT board_secret_marks_zone_id_check CHECK (((char_length(zone_id) >= 1) AND (char_length(zone_id) <= 64)))
);

CREATE TABLE public.board_secret_states (
    board_id uuid NOT NULL,
    zone_id text NOT NULL,
    armed boolean DEFAULT true NOT NULL,
    times_sprung integer DEFAULT 0 NOT NULL,
    pending_token_id uuid,
    pending_key uuid,
    CONSTRAINT board_secret_states_times_sprung_check CHECK ((times_sprung >= 0)),
    CONSTRAINT board_secret_states_zone_id_check CHECK (((char_length(zone_id) >= 1) AND (char_length(zone_id) <= 64)))
);

CREATE TABLE public.board_secrets (
    board_id uuid NOT NULL,
    data jsonb NOT NULL,
    ambient_seq bigint,
    CONSTRAINT board_secrets_data_check CHECK (((jsonb_typeof(data) = 'object'::text) AND (octet_length((data)::text) <= 65536)))
);

CREATE TABLE public.boards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    map_snapshot jsonb NOT NULL,
    schema_version integer NOT NULL,
    background_asset_id uuid,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    name text DEFAULT 'Tablero'::text NOT NULL,
    source_map_id uuid,
    CONSTRAINT boards_map_snapshot_check CHECK (((octet_length((map_snapshot)::text) <= 65536) AND public.board_snapshot_is_public(map_snapshot))),
    CONSTRAINT boards_name_check CHECK ((((char_length(name) >= 1) AND (char_length(name) <= 60)) AND (name = btrim(name)) AND (name !~ '[[:cntrl:]]'::text))),
    CONSTRAINT boards_schema_version_check CHECK ((schema_version >= 1)),
    CONSTRAINT boards_version_check CHECK ((version >= 1))
);

CREATE TABLE public.campaign_days (
    campaign_id uuid NOT NULL,
    day integer DEFAULT 1 NOT NULL,
    short_rest uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    needs text DEFAULT 'off'::text NOT NULL,
    sleep_saves boolean DEFAULT false NOT NULL,
    CONSTRAINT campaign_days_day_check CHECK (((day >= 1) AND (day <= 100000))),
    CONSTRAINT campaign_days_needs_check CHECK ((needs = ANY (ARRAY['off'::text, 'count'::text])))
);

CREATE TABLE public.campaign_dossiers (
    campaign_id uuid NOT NULL,
    data jsonb NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT campaign_dossiers_data_check CHECK (((jsonb_typeof(data) = 'object'::text) AND (octet_length((data)::text) <= 32768))),
    CONSTRAINT campaign_dossiers_version_check CHECK ((version >= 1))
);

COMMENT ON COLUMN public.campaign_dossiers.data IS 'Free text written by the gm; may name real people. Exported with the account (export_dossiers) and deleted with the campaign.';

CREATE TABLE public.campaign_invites (
    token_hash bytea NOT NULL,
    seat_id uuid NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone
);

CREATE TABLE public.campaign_members (
    campaign_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL,
    CONSTRAINT campaign_members_role_check CHECK ((role = ANY (ARRAY['gm'::text, 'player'::text])))
);

CREATE TABLE public.character_concentration (
    character_id uuid NOT NULL,
    spell_id text NOT NULL,
    level integer NOT NULL,
    CONSTRAINT character_concentration_level_check CHECK (((level >= 0) AND (level <= 9))),
    CONSTRAINT character_concentration_spell_id_check CHECK (public.game_event_slug_ok(to_jsonb(spell_id)))
);

CREATE TABLE public.character_wear (
    character_id uuid NOT NULL,
    spent_hit_dice jsonb DEFAULT '{}'::jsonb NOT NULL,
    days_without_food integer DEFAULT 0 NOT NULL,
    hunger_levels integer DEFAULT 0 NOT NULL,
    thirst_levels integer DEFAULT 0 NOT NULL,
    empty_waterskins integer DEFAULT 0 NOT NULL,
    sleepless_nights integer DEFAULT 0 NOT NULL,
    spent_features jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT character_wear_days_without_food_check CHECK (((days_without_food >= 0) AND (days_without_food <= 100000))),
    CONSTRAINT character_wear_empty_waterskins_check CHECK (((empty_waterskins >= 0) AND (empty_waterskins <= 1000))),
    CONSTRAINT character_wear_hunger_levels_check CHECK (((hunger_levels >= 0) AND (hunger_levels <= 6))),
    CONSTRAINT character_wear_sleepless_nights_check CHECK (((sleepless_nights >= 0) AND (sleepless_nights <= 100000))),
    CONSTRAINT character_wear_spent_features_check CHECK ((jsonb_typeof(spent_features) = 'object'::text)),
    CONSTRAINT character_wear_spent_hit_dice_check CHECK ((jsonb_typeof(spent_hit_dice) = 'object'::text)),
    CONSTRAINT character_wear_thirst_levels_check CHECK (((thirst_levels >= 0) AND (thirst_levels <= 6)))
);

CREATE TABLE public.characters (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    profile_id text NOT NULL,
    schema_version integer NOT NULL,
    data jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    portrait_asset_id uuid,
    CONSTRAINT characters_data_check CHECK (((jsonb_typeof(data) = 'object'::text) AND (octet_length((data)::text) < 262144))),
    CONSTRAINT characters_profile_id_check CHECK ((profile_id ~ '^[a-z0-9][a-z0-9.-]{0,63}$'::text)),
    CONSTRAINT characters_schema_version_check CHECK ((schema_version >= 1))
);

CREATE TABLE public.combatants (
    combat_id uuid NOT NULL,
    token_id uuid NOT NULL,
    "position" integer NOT NULL,
    initiative integer NOT NULL,
    initiative_bonus integer DEFAULT 0 NOT NULL,
    surprised boolean DEFAULT false NOT NULL,
    controller text NOT NULL,
    seat_id uuid,
    moved_feet integer DEFAULT 0 NOT NULL,
    dashes smallint DEFAULT 0 NOT NULL,
    action_used boolean DEFAULT false NOT NULL,
    bonus_used boolean DEFAULT false NOT NULL,
    attacks_made smallint DEFAULT 0 NOT NULL,
    disengaged boolean DEFAULT false NOT NULL,
    dodging boolean DEFAULT false NOT NULL,
    reaction_used boolean DEFAULT false NOT NULL,
    hold_reaction boolean DEFAULT false NOT NULL,
    fell_round integer,
    surged boolean DEFAULT false NOT NULL,
    marks text[] DEFAULT '{}'::text[] NOT NULL,
    aftermath jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT combatants_aftermath_check CHECK (((jsonb_typeof(aftermath) = 'array'::text) AND (pg_column_size(aftermath) <= 4096))),
    CONSTRAINT combatants_attacks_made_check CHECK ((attacks_made >= 0)),
    CONSTRAINT combatants_check CHECK (((controller = 'companion'::text) = (seat_id IS NOT NULL))),
    CONSTRAINT combatants_controller_check CHECK ((controller = ANY (ARRAY['gm'::text, 'player'::text, 'companion'::text]))),
    CONSTRAINT combatants_dashes_check CHECK ((dashes >= 0)),
    CONSTRAINT combatants_fell_round_check CHECK (((fell_round IS NULL) OR (fell_round >= 1))),
    CONSTRAINT combatants_moved_feet_check CHECK ((moved_feet >= 0)),
    CONSTRAINT combatants_position_check CHECK (("position" >= 1))
);

CREATE TABLE public.fog (
    board_id uuid NOT NULL,
    group_key text NOT NULL,
    explored text NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT fog_explored_check CHECK (((char_length(explored) <= 600) AND (explored ~ '^[A-Za-z0-9+/]*={0,2}$'::text))),
    CONSTRAINT fog_group_key_check CHECK ((group_key ~ '^[a-z][a-z0-9_-]{0,31}$'::text))
);

CREATE TABLE public.game_event_counters (
    campaign_id uuid NOT NULL,
    last_seq bigint NOT NULL,
    CONSTRAINT game_event_counters_last_seq_check CHECK ((last_seq > 0))
);

CREATE TABLE public.game_events (
    campaign_id uuid NOT NULL,
    seq bigint NOT NULL,
    actor_kind text NOT NULL,
    actor_user_id uuid,
    actor_seat_id uuid,
    kind text NOT NULL,
    visibility text NOT NULL,
    audience_user_id uuid,
    body jsonb NOT NULL,
    request_key uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT game_events_actor_kind_check CHECK ((actor_kind = ANY (ARRAY['person'::text, 'ai_gm'::text, 'companion'::text]))),
    CONSTRAINT game_events_check CHECK ((((actor_kind = 'person'::text) AND (actor_user_id IS NOT NULL) AND (actor_seat_id IS NULL)) OR ((actor_kind = 'companion'::text) AND (actor_user_id IS NULL) AND (actor_seat_id IS NOT NULL)) OR ((actor_kind = 'ai_gm'::text) AND (actor_user_id IS NULL) AND (actor_seat_id IS NULL)))),
    CONSTRAINT game_events_check1 CHECK (((visibility = 'person'::text) = (audience_user_id IS NOT NULL))),
    CONSTRAINT game_events_check2 CHECK (public.game_event_body_ok(kind, body)),
    CONSTRAINT game_events_kind_check CHECK ((kind = ANY (ARRAY['message'::text, 'narration'::text, 'roll'::text, 'roll_revealed'::text, 'speech'::text, 'combat'::text, 'combat_roll'::text, 'combat_effect'::text, 'session'::text, 'gm_mode'::text, 'combat_area'::text, 'rest'::text, 'award'::text, 'map_wanted'::text]))),
    CONSTRAINT game_events_seq_check CHECK ((seq > 0)),
    CONSTRAINT game_events_visibility_check CHECK ((visibility = ANY (ARRAY['all'::text, 'gm'::text, 'person'::text])))
);

CREATE TABLE public.gm_combat_proposals (
    proposal_id uuid NOT NULL
);

CREATE TABLE public.homebrew_grants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    character_id uuid NOT NULL,
    item jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT homebrew_grants_item_check CHECK (((jsonb_typeof(item) = 'object'::text) AND (octet_length((item)::text) < 16384)))
);

CREATE TABLE public.homebrew_images (
    asset_id uuid NOT NULL,
    character_id uuid NOT NULL
);

CREATE TABLE public.homebrew_rulings (
    campaign_id uuid NOT NULL,
    character_id uuid NOT NULL,
    item_id text NOT NULL,
    content text NOT NULL,
    verdict text NOT NULL,
    decided_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT homebrew_rulings_content_check CHECK (((char_length(content) >= 1) AND (char_length(content) <= 8000))),
    CONSTRAINT homebrew_rulings_item_id_check CHECK (((char_length(item_id) >= 1) AND (char_length(item_id) <= 60))),
    CONSTRAINT homebrew_rulings_verdict_check CHECK ((verdict = ANY (ARRAY['accepted'::text, 'plain'::text])))
);

CREATE TABLE public.lasting_effects (
    token_id uuid NOT NULL,
    effect jsonb NOT NULL,
    CONSTRAINT lasting_effects_effect_check CHECK (((jsonb_typeof(effect) = 'object'::text) AND (pg_column_size(effect) <= 4096)))
);

CREATE TABLE public.maps (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    name text NOT NULL,
    schema_version integer NOT NULL,
    data jsonb NOT NULL,
    background_asset_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT maps_data_check CHECK (((jsonb_typeof(data) = 'object'::text) AND (octet_length((data)::text) <= 65536))),
    CONSTRAINT maps_name_check CHECK ((((char_length(name) >= 1) AND (char_length(name) <= 80)) AND (name !~ '[[:cntrl:]]'::text) AND (btrim(name) <> ''::text))),
    CONSTRAINT maps_schema_version_check CHECK ((schema_version >= 1))
);

CREATE TABLE public.place_townsfolk (
    campaign_id uuid NOT NULL,
    place_id uuid NOT NULL,
    data jsonb NOT NULL,
    CONSTRAINT place_townsfolk_data_check CHECK (((jsonb_typeof(data) = 'object'::text) AND (octet_length((data)::text) <= 32768)))
);

COMMENT ON COLUMN public.place_townsfolk.data IS 'Free text written by the gm or by the AI for them. Exported with the account and deleted with the campaign.';

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    display_name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    die_color text,
    CONSTRAINT profiles_die_color_check CHECK ((die_color = ANY (ARRAY['bone'::text, 'crimson'::text, 'orange'::text, 'gold'::text, 'forest'::text, 'teal'::text, 'azure'::text, 'violet'::text, 'rose'::text, 'slate'::text, 'onyx'::text]))),
    CONSTRAINT profiles_display_name_check CHECK ((((char_length(display_name) >= 1) AND (char_length(display_name) <= 40)) AND (display_name = btrim(display_name))))
);

CREATE TABLE public.roll_secrets (
    roll_id uuid NOT NULL,
    outcome jsonb NOT NULL,
    outcome_text text NOT NULL,
    total integer NOT NULL,
    success boolean,
    salt text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT roll_secrets_check CHECK (((outcome_text)::jsonb = outcome)),
    CONSTRAINT roll_secrets_check1 CHECK ((total = ((outcome ->> 'total'::text))::integer)),
    CONSTRAINT roll_secrets_check2 CHECK ((NOT (success IS DISTINCT FROM ((outcome ->> 'success'::text))::boolean))),
    CONSTRAINT roll_secrets_outcome_check CHECK ((jsonb_typeof(outcome) = 'object'::text)),
    CONSTRAINT roll_secrets_salt_check CHECK ((salt ~ '^[0-9a-f]{64}$'::text))
);

CREATE TABLE public.seat_characters (
    seat_id uuid NOT NULL,
    character_id uuid NOT NULL,
    principal boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.session_notes (
    session_id uuid NOT NULL,
    up_to bigint NOT NULL,
    text text DEFAULT ''::text NOT NULL,
    lease_id uuid,
    lease_until timestamp with time zone,
    CONSTRAINT session_notes_check CHECK (((lease_id IS NULL) = (lease_until IS NULL))),
    CONSTRAINT session_notes_text_check CHECK ((char_length(text) <= 8000))
);

CREATE TABLE public.table_notices (
    id bigint NOT NULL,
    campaign_id uuid NOT NULL,
    kind text NOT NULL,
    subject uuid NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT table_notices_kind_check CHECK ((kind = ANY (ARRAY['board'::text, 'boards'::text, 'rolls'::text, 'seats'::text, 'events'::text, 'turn'::text, 'combat'::text, 'sessions'::text, 'days'::text]))),
    CONSTRAINT table_notices_version_check CHECK ((version >= 1))
);

ALTER TABLE public.table_notices ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.table_notices_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.token_secrets (
    token_id uuid NOT NULL,
    copy_of uuid,
    real_label text,
    real_side text,
    cover_portrait text,
    CONSTRAINT token_secrets_check CHECK ((copy_of <> token_id)),
    CONSTRAINT token_secrets_cover_portrait_check CHECK (((cover_portrait IS NULL) OR (cover_portrait ~ '^(creature:)?[a-z0-9-]{1,60}$'::text))),
    CONSTRAINT token_secrets_disguise_whole CHECK (((real_label IS NULL) = (real_side IS NULL))),
    CONSTRAINT token_secrets_one_kind CHECK ((num_nonnulls(copy_of, real_label) = 1)),
    CONSTRAINT token_secrets_portrait_of_disguise CHECK (((cover_portrait IS NULL) OR (real_label IS NOT NULL))),
    CONSTRAINT token_secrets_real_label_check CHECK (((real_label IS NULL) OR (((char_length(real_label) >= 1) AND (char_length(real_label) <= 40)) AND (real_label !~ '[[:cntrl:]]'::text)))),
    CONSTRAINT token_secrets_real_side_check CHECK ((real_side = ANY (ARRAY['foe'::text, 'neutral'::text])))
);

CREATE TABLE public.token_walks (
    token_id uuid NOT NULL,
    board_id uuid NOT NULL,
    home_x integer NOT NULL,
    home_y integer NOT NULL,
    last_x integer NOT NULL,
    last_y integer NOT NULL,
    route jsonb,
    leg integer DEFAULT 0 NOT NULL,
    CONSTRAINT token_walks_home_x_check CHECK (((home_x >= 0) AND (home_x <= 59))),
    CONSTRAINT token_walks_home_y_check CHECK (((home_y >= 0) AND (home_y <= 59))),
    CONSTRAINT token_walks_last_x_check CHECK (((last_x >= 0) AND (last_x <= 59))),
    CONSTRAINT token_walks_last_y_check CHECK (((last_y >= 0) AND (last_y <= 59))),
    CONSTRAINT token_walks_leg_check CHECK (((leg >= 0) AND (leg <= 37))),
    CONSTRAINT token_walks_route_check CHECK (((route IS NULL) OR ((jsonb_typeof(route) = 'array'::text) AND ((jsonb_array_length(route) >= 1) AND (jsonb_array_length(route) <= 20)))))
);

CREATE TABLE public.tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    board_id uuid NOT NULL,
    side text NOT NULL,
    owner_id uuid,
    character_id uuid,
    x integer NOT NULL,
    y integer NOT NULL,
    size integer NOT NULL,
    category text DEFAULT 'medium'::text NOT NULL,
    label text DEFAULT ''::text NOT NULL,
    speed_feet integer DEFAULT 30 NOT NULL,
    light jsonb,
    visible_to_party boolean DEFAULT false NOT NULL,
    hidden boolean DEFAULT false NOT NULL,
    ambient_script text,
    darkvision_feet integer DEFAULT 0 NOT NULL,
    monster_id text,
    hp_current integer,
    hp_max integer,
    bars jsonb DEFAULT '[null, null, null]'::jsonb NOT NULL,
    border_color text,
    conditions text[] DEFAULT '{}'::text[] NOT NULL,
    exhaustion smallint DEFAULT 0 NOT NULL,
    death_successes smallint DEFAULT 0 NOT NULL,
    death_failures smallint DEFAULT 0 NOT NULL,
    stable boolean DEFAULT false NOT NULL,
    notice_dc integer,
    portrait text,
    CONSTRAINT tokens_ambient_script_side CHECK (((ambient_script IS NULL) OR (side = 'ambient'::text))),
    CONSTRAINT tokens_ambient_script_slug CHECK (((ambient_script ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND (char_length(ambient_script) <= 60))),
    CONSTRAINT tokens_bars_valid CHECK (public.token_bars_valid(bars)),
    CONSTRAINT tokens_border_color_check CHECK (((border_color ~ '^#[0-9a-f]{6}$'::text) IS NOT FALSE)),
    CONSTRAINT tokens_category_check CHECK ((category = ANY (ARRAY['tiny'::text, 'small'::text, 'medium'::text, 'large'::text, 'huge'::text, 'gargantuan'::text]))),
    CONSTRAINT tokens_check CHECK ((size =
CASE category
    WHEN 'large'::text THEN 2
    WHEN 'huge'::text THEN 3
    WHEN 'gargantuan'::text THEN 4
    ELSE 1
END)),
    CONSTRAINT tokens_conditions_valid CHECK (public.token_conditions_valid(conditions)),
    CONSTRAINT tokens_darkvision_feet_check CHECK (((darkvision_feet >= 0) AND (darkvision_feet <= 1000))),
    CONSTRAINT tokens_death_failures_check CHECK (((death_failures >= 0) AND (death_failures <= 3))),
    CONSTRAINT tokens_death_successes_check CHECK (((death_successes >= 0) AND (death_successes <= 3))),
    CONSTRAINT tokens_exhaustion_check CHECK (((exhaustion >= 0) AND (exhaustion <= 6))),
    CONSTRAINT tokens_hp_current_range CHECK (((hp_current >= '-9999'::integer) AND (hp_current <= hp_max))),
    CONSTRAINT tokens_hp_max_range CHECK (((hp_max >= 1) AND (hp_max <= 9999))),
    CONSTRAINT tokens_hp_together CHECK (((hp_current IS NULL) = (hp_max IS NULL))),
    CONSTRAINT tokens_label_check CHECK (((char_length(label) <= 40) AND (label !~ '[[:cntrl:]]'::text))),
    CONSTRAINT tokens_light_check CHECK (((light IS NULL) OR ((jsonb_typeof(light) = 'object'::text) AND (octet_length((light)::text) <= 512)))),
    CONSTRAINT tokens_monster_id_slug CHECK (((monster_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND (char_length(monster_id) <= 60))),
    CONSTRAINT tokens_notice_dc_check CHECK (((notice_dc >= 1) AND (notice_dc <= 30))),
    CONSTRAINT tokens_portrait_check CHECK (((portrait ~ '^[a-z]+(-[a-z]+)*$'::text) AND (length(portrait) <= 60))),
    CONSTRAINT tokens_side_check CHECK ((side = ANY (ARRAY['party'::text, 'foe'::text, 'neutral'::text, 'ambient'::text]))),
    CONSTRAINT tokens_size_check CHECK (((size >= 1) AND (size <= 4))),
    CONSTRAINT tokens_speed_feet_check CHECK (((speed_feet >= 0) AND (speed_feet <= 1000))),
    CONSTRAINT tokens_x_check CHECK (((x >= 0) AND (x <= 59))),
    CONSTRAINT tokens_y_check CHECK (((y >= 0) AND (y <= 59)))
);

ALTER TABLE ONLY public.ai_calls
    ADD CONSTRAINT ai_calls_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.assets
    ADD CONSTRAINT assets_key_key UNIQUE (key);

ALTER TABLE ONLY public.assets
    ADD CONSTRAINT assets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.board_secret_marks
    ADD CONSTRAINT board_secret_marks_pkey PRIMARY KEY (board_id, zone_id, token_id);

ALTER TABLE ONLY public.board_secret_states
    ADD CONSTRAINT board_secret_states_pkey PRIMARY KEY (board_id, zone_id);

ALTER TABLE ONLY public.board_secrets
    ADD CONSTRAINT board_secrets_pkey PRIMARY KEY (board_id);

ALTER TABLE ONLY public.boards
    ADD CONSTRAINT boards_campaign_id_id_key UNIQUE (campaign_id, id);

ALTER TABLE ONLY public.boards
    ADD CONSTRAINT boards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.campaign_days
    ADD CONSTRAINT campaign_days_pkey PRIMARY KEY (campaign_id);

ALTER TABLE ONLY public.campaign_dossiers
    ADD CONSTRAINT campaign_dossiers_pkey PRIMARY KEY (campaign_id);

ALTER TABLE ONLY public.campaign_invites
    ADD CONSTRAINT campaign_invites_pkey PRIMARY KEY (token_hash);

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_pkey PRIMARY KEY (campaign_id, user_id);

ALTER TABLE ONLY public.campaign_seats
    ADD CONSTRAINT campaign_seats_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.campaign_seats
    ADD CONSTRAINT campaign_seats_position_unique UNIQUE (campaign_id, "position");

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.character_concentration
    ADD CONSTRAINT character_concentration_pkey PRIMARY KEY (character_id);

ALTER TABLE ONLY public.character_wear
    ADD CONSTRAINT character_wear_pkey PRIMARY KEY (character_id);

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.combatants
    ADD CONSTRAINT combatants_pkey PRIMARY KEY (combat_id, token_id);

ALTER TABLE ONLY public.combats
    ADD CONSTRAINT combats_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.fog
    ADD CONSTRAINT fog_pkey PRIMARY KEY (board_id, group_key);

ALTER TABLE ONLY public.game_event_counters
    ADD CONSTRAINT game_event_counters_pkey PRIMARY KEY (campaign_id);

ALTER TABLE ONLY public.game_events
    ADD CONSTRAINT game_events_pkey PRIMARY KEY (campaign_id, seq);

ALTER TABLE ONLY public.game_sessions
    ADD CONSTRAINT game_sessions_campaign_id_number_key UNIQUE (campaign_id, number);

ALTER TABLE ONLY public.game_sessions
    ADD CONSTRAINT game_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.gm_combat_proposals
    ADD CONSTRAINT gm_combat_proposals_pkey PRIMARY KEY (proposal_id);

ALTER TABLE ONLY public.gm_proposals
    ADD CONSTRAINT gm_proposals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.homebrew_grants
    ADD CONSTRAINT homebrew_grants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.homebrew_images
    ADD CONSTRAINT homebrew_images_pkey PRIMARY KEY (asset_id, character_id);

ALTER TABLE ONLY public.homebrew_rulings
    ADD CONSTRAINT homebrew_rulings_pkey PRIMARY KEY (campaign_id, character_id, item_id);

ALTER TABLE ONLY public.lasting_effects
    ADD CONSTRAINT lasting_effects_pkey PRIMARY KEY (token_id);

ALTER TABLE ONLY public.maps
    ADD CONSTRAINT maps_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.place_townsfolk
    ADD CONSTRAINT place_townsfolk_pkey PRIMARY KEY (campaign_id, place_id);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.roll_secrets
    ADD CONSTRAINT roll_secrets_pkey PRIMARY KEY (roll_id);

ALTER TABLE ONLY public.rolls
    ADD CONSTRAINT rolls_campaign_id_request_key_key UNIQUE (campaign_id, request_key);

ALTER TABLE ONLY public.rolls
    ADD CONSTRAINT rolls_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.seat_characters
    ADD CONSTRAINT seat_characters_pkey PRIMARY KEY (seat_id, character_id);

ALTER TABLE ONLY public.session_notes
    ADD CONSTRAINT session_notes_pkey PRIMARY KEY (session_id);

ALTER TABLE ONLY public.table_notices
    ADD CONSTRAINT table_notices_campaign_id_kind_subject_key UNIQUE (campaign_id, kind, subject);

ALTER TABLE ONLY public.table_notices
    ADD CONSTRAINT table_notices_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.token_secrets
    ADD CONSTRAINT token_secrets_pkey PRIMARY KEY (token_id);

ALTER TABLE ONLY public.token_walks
    ADD CONSTRAINT token_walks_pkey PRIMARY KEY (token_id);

ALTER TABLE ONLY public.tokens
    ADD CONSTRAINT tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.turn_states
    ADD CONSTRAINT turn_states_pkey PRIMARY KEY (campaign_id);

CREATE INDEX ai_calls_campaign_idx ON public.ai_calls USING btree (campaign_id);

CREATE INDEX ai_calls_created_idx ON public.ai_calls USING btree (created_at);

CREATE INDEX ai_calls_user_day_idx ON public.ai_calls USING btree (user_id, created_at);

CREATE INDEX assets_owner_idx ON public.assets USING btree (owner_id);

CREATE INDEX assets_pending_idx ON public.assets USING btree (created_at) WHERE (status = 'pending'::text);

CREATE INDEX board_secret_marks_token_idx ON public.board_secret_marks USING btree (token_id);

CREATE INDEX board_secret_states_token_idx ON public.board_secret_states USING btree (pending_token_id);

CREATE INDEX boards_campaign_source_map_idx ON public.boards USING btree (campaign_id, source_map_id);

CREATE INDEX campaign_invites_created_by_idx ON public.campaign_invites USING btree (created_by);

CREATE INDEX campaign_invites_seat_id_idx ON public.campaign_invites USING btree (seat_id);

CREATE INDEX campaign_members_user_id_idx ON public.campaign_members USING btree (user_id);

CREATE INDEX campaign_seats_character_id_idx ON public.campaign_seats USING btree (character_id) WHERE (character_id IS NOT NULL);

CREATE UNIQUE INDEX campaign_seats_one_per_person ON public.campaign_seats USING btree (campaign_id, user_id) WHERE (user_id IS NOT NULL);

CREATE INDEX campaign_seats_user_id_idx ON public.campaign_seats USING btree (user_id) WHERE (user_id IS NOT NULL);

CREATE UNIQUE INDEX campaigns_one_sandbox_per_owner ON public.campaigns USING btree (owner_id) WHERE (kind = 'sandbox'::text);

CREATE INDEX campaigns_owner_id_idx ON public.campaigns USING btree (owner_id);

CREATE INDEX characters_owner_id_idx ON public.characters USING btree (owner_id);

CREATE INDEX characters_portrait_asset_id_idx ON public.characters USING btree (portrait_asset_id) WHERE (portrait_asset_id IS NOT NULL);

CREATE INDEX combatants_position_idx ON public.combatants USING btree (combat_id, "position");

CREATE INDEX combatants_seat_id_idx ON public.combatants USING btree (seat_id) WHERE (seat_id IS NOT NULL);

CREATE INDEX combatants_token_id_idx ON public.combatants USING btree (token_id);

CREATE INDEX combats_board_id_idx ON public.combats USING btree (board_id);

CREATE UNIQUE INDEX combats_campaign_id_idx ON public.combats USING btree (campaign_id);

CREATE INDEX combats_started_by_idx ON public.combats USING btree (started_by) WHERE (started_by IS NOT NULL);

CREATE INDEX game_events_actor_idx ON public.game_events USING btree (actor_user_id, created_at DESC) WHERE (actor_user_id IS NOT NULL);

CREATE INDEX game_events_audience_idx ON public.game_events USING btree (audience_user_id) WHERE (audience_user_id IS NOT NULL);

CREATE UNIQUE INDEX game_events_one_reveal_idx ON public.game_events USING btree (campaign_id, ((body ->> 'roll_id'::text))) WHERE (kind = 'roll_revealed'::text);

CREATE UNIQUE INDEX game_events_request_key_idx ON public.game_events USING btree (campaign_id, request_key) WHERE (request_key IS NOT NULL);

CREATE UNIQUE INDEX game_sessions_one_open_idx ON public.game_sessions USING btree (campaign_id) WHERE (ended_at IS NULL);

CREATE INDEX gm_proposals_board_idx ON public.gm_proposals USING btree (board_id);

CREATE UNIQUE INDEX gm_proposals_one_pending_idx ON public.gm_proposals USING btree (campaign_id) WHERE (status = 'pending'::text);

CREATE INDEX gm_proposals_requested_by_idx ON public.gm_proposals USING btree (requested_by);

CREATE INDEX homebrew_grants_campaign_id_idx ON public.homebrew_grants USING btree (campaign_id);

CREATE INDEX homebrew_grants_character_id_idx ON public.homebrew_grants USING btree (character_id);

CREATE INDEX homebrew_images_character_id_idx ON public.homebrew_images USING btree (character_id);

CREATE INDEX homebrew_rulings_character_id_idx ON public.homebrew_rulings USING btree (character_id);

CREATE INDEX maps_owner_id_idx ON public.maps USING btree (owner_id);

CREATE INDEX rolls_actor_created_idx ON public.rolls USING btree (actor_id, created_at DESC);

CREATE INDEX rolls_campaign_created_idx ON public.rolls USING btree (campaign_id, created_at DESC);

CREATE INDEX seat_characters_character_id_idx ON public.seat_characters USING btree (character_id);

CREATE UNIQUE INDEX seat_characters_one_principal ON public.seat_characters USING btree (seat_id) WHERE principal;

CREATE INDEX token_secrets_copy_of_idx ON public.token_secrets USING btree (copy_of);

CREATE INDEX token_walks_board_idx ON public.token_walks USING btree (board_id);

CREATE INDEX tokens_board_id_idx ON public.tokens USING btree (board_id);

CREATE INDEX tokens_character_id_idx ON public.tokens USING btree (character_id);

CREATE INDEX tokens_owner_id_idx ON public.tokens USING btree (owner_id);

CREATE INDEX turn_states_acting_seat_id_idx ON public.turn_states USING btree (acting_seat_id) WHERE (acting_seat_id IS NOT NULL);

CREATE INDEX turn_states_combat_id_idx ON public.turn_states USING btree (combat_id) WHERE (combat_id IS NOT NULL);

CREATE INDEX turn_states_opened_by_idx ON public.turn_states USING btree (opened_by) WHERE (opened_by IS NOT NULL);

CREATE INDEX turn_states_proposal_id_idx ON public.turn_states USING btree (proposal_id) WHERE (proposal_id IS NOT NULL);

CREATE TRIGGER assets_check_insert BEFORE INSERT ON public.assets FOR EACH ROW EXECUTE FUNCTION public.assets_check_insert();

CREATE TRIGGER assets_guard_update BEFORE UPDATE ON public.assets FOR EACH ROW EXECUTE FUNCTION public.assets_guard_update();

CREATE TRIGGER boards_limit_per_campaign BEFORE INSERT ON public.boards FOR EACH ROW EXECUTE FUNCTION public.boards_limit();

CREATE TRIGGER boards_touch_version BEFORE UPDATE ON public.boards FOR EACH ROW EXECUTE FUNCTION public.boards_touch();

CREATE TRIGGER campaign_days_close_short_rest BEFORE UPDATE OF day ON public.campaign_days FOR EACH ROW WHEN ((old.day IS DISTINCT FROM new.day)) EXECUTE FUNCTION public.campaign_days_close_short_rest();

CREATE TRIGGER campaign_seats_clear_characters_when_freed AFTER UPDATE OF user_id ON public.campaign_seats FOR EACH ROW WHEN (((old.user_id IS NOT NULL) AND (new.user_id IS DISTINCT FROM old.user_id))) EXECUTE FUNCTION public.campaign_seats_clear_characters();

CREATE TRIGGER campaign_seats_limit_per_campaign BEFORE INSERT ON public.campaign_seats FOR EACH ROW EXECUTE FUNCTION public.campaign_seats_limit();

CREATE TRIGGER campaigns_add_owner_as_gm AFTER INSERT ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.campaigns_add_owner();

CREATE TRIGGER campaigns_limit_per_owner BEFORE INSERT ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.campaigns_limit();

CREATE TRIGGER character_concentration_mark AFTER INSERT OR DELETE OR UPDATE ON public.character_concentration FOR EACH ROW EXECUTE FUNCTION public.concentration_mark();

CREATE TRIGGER character_concentration_replaced AFTER UPDATE ON public.character_concentration FOR EACH ROW EXECUTE FUNCTION public.lasting_effect_replaced();

CREATE TRIGGER characters_homebrew_images_insert AFTER INSERT ON public.characters FOR EACH ROW WHEN ((new.data ? 'homebrew'::text)) EXECUTE FUNCTION public.homebrew_images_follow();

CREATE TRIGGER characters_homebrew_images_update AFTER UPDATE OF data ON public.characters FOR EACH ROW WHEN (((old.data -> 'homebrew'::text) IS DISTINCT FROM (new.data -> 'homebrew'::text))) EXECUTE FUNCTION public.homebrew_images_follow();

CREATE TRIGGER characters_limit_per_owner BEFORE INSERT ON public.characters FOR EACH ROW EXECUTE FUNCTION public.characters_limit();

CREATE TRIGGER characters_touch_updated_at BEFORE UPDATE ON public.characters FOR EACH ROW EXECUTE FUNCTION public.characters_touch();

CREATE TRIGGER combat_close_short_rest AFTER INSERT ON public.combats FOR EACH ROW EXECUTE FUNCTION public.combat_close_short_rest();

CREATE TRIGGER combats_released AFTER DELETE ON public.combats FOR EACH ROW EXECUTE FUNCTION public.combats_released();

CREATE TRIGGER combats_touch_version BEFORE UPDATE ON public.combats FOR EACH ROW EXECUTE FUNCTION public.combats_touch();

CREATE TRIGGER game_events_append_only BEFORE DELETE OR UPDATE ON public.game_events FOR EACH ROW EXECUTE FUNCTION public.game_events_append_only();

CREATE TRIGGER game_events_no_truncate BEFORE TRUNCATE ON public.game_events FOR EACH STATEMENT EXECUTE FUNCTION public.game_events_append_only();

CREATE TRIGGER game_sessions_reopen_campaign AFTER INSERT ON public.game_sessions FOR EACH ROW EXECUTE FUNCTION public.reopen_campaign();

CREATE TRIGGER homebrew_grants_images AFTER DELETE ON public.homebrew_grants FOR EACH ROW EXECUTE FUNCTION public.homebrew_images_follow();

CREATE TRIGGER maps_limit_per_owner BEFORE INSERT ON public.maps FOR EACH ROW EXECUTE FUNCTION public.maps_limit();

CREATE TRIGGER maps_touch_updated_at BEFORE UPDATE ON public.maps FOR EACH ROW EXECUTE FUNCTION public.maps_touch();

CREATE TRIGGER place_townsfolk_limit BEFORE INSERT ON public.place_townsfolk FOR EACH ROW EXECUTE FUNCTION public.place_townsfolk_limit();

CREATE TRIGGER roll_secrets_guard BEFORE INSERT OR UPDATE ON public.roll_secrets FOR EACH ROW EXECUTE FUNCTION public.roll_secrets_guard();

CREATE TRIGGER roll_secrets_no_delete BEFORE DELETE ON public.roll_secrets FOR EACH ROW EXECUTE FUNCTION public.roll_secrets_no_delete();

CREATE TRIGGER roll_secrets_no_truncate BEFORE TRUNCATE ON public.roll_secrets FOR EACH STATEMENT EXECUTE FUNCTION public.rolls_no_truncate();

CREATE TRIGGER rolls_check_insert BEFORE INSERT ON public.rolls FOR EACH ROW EXECUTE FUNCTION public.rolls_check_insert();

CREATE TRIGGER rolls_immutable BEFORE UPDATE ON public.rolls FOR EACH ROW EXECUTE FUNCTION public.rolls_immutable();

CREATE TRIGGER rolls_no_delete BEFORE DELETE ON public.rolls FOR EACH ROW EXECUTE FUNCTION public.rolls_no_delete();

CREATE TRIGGER rolls_no_truncate BEFORE TRUNCATE ON public.rolls FOR EACH STATEMENT EXECUTE FUNCTION public.rolls_no_truncate();

CREATE TRIGGER table_notice_active_board AFTER UPDATE OF active_board_id ON public.campaigns FOR EACH ROW WHEN ((old.active_board_id IS DISTINCT FROM new.active_board_id)) EXECUTE FUNCTION public.table_notice_active_board();

CREATE CONSTRAINT TRIGGER table_notice_board AFTER INSERT OR UPDATE ON public.boards DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.table_notice_board();

CREATE TRIGGER table_notice_board_gone AFTER DELETE ON public.boards FOR EACH ROW EXECUTE FUNCTION public.table_notice_board_gone();

CREATE TRIGGER table_notice_castings AFTER INSERT OR DELETE OR UPDATE ON public.seat_characters FOR EACH ROW EXECUTE FUNCTION public.table_notice_castings();

CREATE TRIGGER table_notice_combat AFTER INSERT OR DELETE OR UPDATE ON public.combats FOR EACH ROW EXECUTE FUNCTION public.table_notice_combat();

CREATE TRIGGER table_notice_days AFTER INSERT OR UPDATE ON public.campaign_days FOR EACH ROW EXECUTE FUNCTION public.table_notice_days();

CREATE TRIGGER table_notice_events AFTER INSERT ON public.game_events FOR EACH ROW EXECUTE FUNCTION public.table_notice_events();

CREATE TRIGGER table_notice_rolls AFTER INSERT OR UPDATE ON public.rolls FOR EACH ROW EXECUTE FUNCTION public.table_notice_rolls();

CREATE TRIGGER table_notice_seats AFTER INSERT OR DELETE OR UPDATE ON public.campaign_seats FOR EACH ROW EXECUTE FUNCTION public.table_notice_seats();

CREATE TRIGGER table_notice_sessions AFTER INSERT OR UPDATE ON public.game_sessions FOR EACH ROW EXECUTE FUNCTION public.table_notice_sessions();

CREATE TRIGGER table_notice_turn AFTER INSERT OR UPDATE ON public.turn_states FOR EACH ROW EXECUTE FUNCTION public.table_notice_turn();

CREATE TRIGGER tokens_concentration_unmarked AFTER UPDATE OF conditions ON public.tokens FOR EACH ROW WHEN (((new.character_id IS NOT NULL) AND ('concentrating'::text = ANY (old.conditions)) AND (NOT ('concentrating'::text = ANY (new.conditions))))) EXECUTE FUNCTION public.concentration_unmarked();

CREATE TRIGGER tokens_lasting_effect_ends AFTER UPDATE OF conditions ON public.tokens FOR EACH ROW WHEN ((('concentrating'::text = ANY (old.conditions)) AND (NOT ('concentrating'::text = ANY (new.conditions))))) EXECUTE FUNCTION public.lasting_effect_ends();

CREATE TRIGGER tokens_limit_per_board BEFORE INSERT ON public.tokens FOR EACH ROW EXECUTE FUNCTION public.tokens_limit();

CREATE TRIGGER tokens_remove_copies BEFORE DELETE ON public.tokens FOR EACH ROW EXECUTE FUNCTION public.tokens_remove_copies();

CREATE TRIGGER tokens_touch_board_version AFTER INSERT OR DELETE OR UPDATE ON public.tokens FOR EACH ROW EXECUTE FUNCTION public.tokens_touch_board();

CREATE TRIGGER turn_open_on_action AFTER INSERT ON public.game_events FOR EACH ROW EXECUTE FUNCTION public.turn_open_on_action();

ALTER TABLE ONLY public.ai_calls
    ADD CONSTRAINT ai_calls_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.ai_calls
    ADD CONSTRAINT ai_calls_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.assets
    ADD CONSTRAINT assets_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.board_secret_marks
    ADD CONSTRAINT board_secret_marks_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.boards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.board_secret_marks
    ADD CONSTRAINT board_secret_marks_token_id_fkey FOREIGN KEY (token_id) REFERENCES public.tokens(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.board_secret_states
    ADD CONSTRAINT board_secret_states_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.boards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.board_secret_states
    ADD CONSTRAINT board_secret_states_pending_token_id_fkey FOREIGN KEY (pending_token_id) REFERENCES public.tokens(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.board_secrets
    ADD CONSTRAINT board_secrets_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.boards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.boards
    ADD CONSTRAINT boards_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_days
    ADD CONSTRAINT campaign_days_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_dossiers
    ADD CONSTRAINT campaign_dossiers_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_invites
    ADD CONSTRAINT campaign_invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.campaign_invites
    ADD CONSTRAINT campaign_invites_seat_id_fkey FOREIGN KEY (seat_id) REFERENCES public.campaign_seats(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_seats
    ADD CONSTRAINT campaign_seats_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_seats
    ADD CONSTRAINT campaign_seats_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.campaign_seats
    ADD CONSTRAINT campaign_seats_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_active_board_fkey FOREIGN KEY (id, active_board_id) REFERENCES public.boards(campaign_id, id) ON DELETE SET NULL (active_board_id);

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.character_concentration
    ADD CONSTRAINT character_concentration_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.character_wear
    ADD CONSTRAINT character_wear_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_portrait_asset_id_fkey FOREIGN KEY (portrait_asset_id) REFERENCES public.assets(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.combatants
    ADD CONSTRAINT combatants_combat_id_fkey FOREIGN KEY (combat_id) REFERENCES public.combats(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.combatants
    ADD CONSTRAINT combatants_seat_id_fkey FOREIGN KEY (seat_id) REFERENCES public.campaign_seats(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.combatants
    ADD CONSTRAINT combatants_token_id_fkey FOREIGN KEY (token_id) REFERENCES public.tokens(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.combats
    ADD CONSTRAINT combats_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.boards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.combats
    ADD CONSTRAINT combats_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.combats
    ADD CONSTRAINT combats_started_by_fkey FOREIGN KEY (started_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.fog
    ADD CONSTRAINT fog_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.boards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.game_event_counters
    ADD CONSTRAINT game_event_counters_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.game_events
    ADD CONSTRAINT game_events_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.game_events
    ADD CONSTRAINT game_events_audience_user_id_fkey FOREIGN KEY (audience_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.game_events
    ADD CONSTRAINT game_events_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.game_sessions
    ADD CONSTRAINT game_sessions_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.gm_combat_proposals
    ADD CONSTRAINT gm_combat_proposals_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.gm_proposals(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.gm_proposals
    ADD CONSTRAINT gm_proposals_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.boards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.gm_proposals
    ADD CONSTRAINT gm_proposals_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.gm_proposals
    ADD CONSTRAINT gm_proposals_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.homebrew_grants
    ADD CONSTRAINT homebrew_grants_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.homebrew_grants
    ADD CONSTRAINT homebrew_grants_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.homebrew_images
    ADD CONSTRAINT homebrew_images_asset_id_fkey FOREIGN KEY (asset_id) REFERENCES public.assets(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.homebrew_images
    ADD CONSTRAINT homebrew_images_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.homebrew_rulings
    ADD CONSTRAINT homebrew_rulings_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.homebrew_rulings
    ADD CONSTRAINT homebrew_rulings_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.lasting_effects
    ADD CONSTRAINT lasting_effects_token_id_fkey FOREIGN KEY (token_id) REFERENCES public.tokens(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.maps
    ADD CONSTRAINT maps_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.place_townsfolk
    ADD CONSTRAINT place_townsfolk_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.roll_secrets
    ADD CONSTRAINT roll_secrets_roll_id_fkey FOREIGN KEY (roll_id) REFERENCES public.rolls(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.rolls
    ADD CONSTRAINT rolls_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.rolls
    ADD CONSTRAINT rolls_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.seat_characters
    ADD CONSTRAINT seat_characters_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.seat_characters
    ADD CONSTRAINT seat_characters_seat_id_fkey FOREIGN KEY (seat_id) REFERENCES public.campaign_seats(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.session_notes
    ADD CONSTRAINT session_notes_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.game_sessions(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.table_notices
    ADD CONSTRAINT table_notices_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.token_secrets
    ADD CONSTRAINT token_secrets_copy_of_fkey FOREIGN KEY (copy_of) REFERENCES public.tokens(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.token_secrets
    ADD CONSTRAINT token_secrets_token_id_fkey FOREIGN KEY (token_id) REFERENCES public.tokens(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.token_walks
    ADD CONSTRAINT token_walks_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.boards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.token_walks
    ADD CONSTRAINT token_walks_token_id_fkey FOREIGN KEY (token_id) REFERENCES public.tokens(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tokens
    ADD CONSTRAINT tokens_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.boards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tokens
    ADD CONSTRAINT tokens_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tokens
    ADD CONSTRAINT tokens_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.turn_states
    ADD CONSTRAINT turn_states_acting_seat_id_fkey FOREIGN KEY (acting_seat_id) REFERENCES public.campaign_seats(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.turn_states
    ADD CONSTRAINT turn_states_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.turn_states
    ADD CONSTRAINT turn_states_combat_id_fkey FOREIGN KEY (combat_id) REFERENCES public.combats(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.turn_states
    ADD CONSTRAINT turn_states_opened_by_fkey FOREIGN KEY (opened_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.turn_states
    ADD CONSTRAINT turn_states_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.gm_proposals(id) ON DELETE SET NULL;

ALTER TABLE public.ai_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY ai_calls_select_own ON public.ai_calls FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY assets_select_own ON public.assets FOR SELECT TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE public.board_secret_marks ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.board_secret_states ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.board_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY board_secrets_select_gm ON public.board_secrets FOR SELECT TO authenticated USING ((board_id IN ( SELECT b.id
   FROM public.boards b
  WHERE public.is_campaign_gm(b.campaign_id))));

ALTER TABLE public.boards ENABLE ROW LEVEL SECURITY;

CREATE POLICY boards_delete_gm ON public.boards FOR DELETE TO authenticated USING (public.is_campaign_gm(campaign_id));

CREATE POLICY boards_insert_gm ON public.boards FOR INSERT TO authenticated WITH CHECK (public.is_campaign_gm(campaign_id));

CREATE POLICY boards_select ON public.boards FOR SELECT TO authenticated USING ((public.is_campaign_gm(campaign_id) OR (id IN ( SELECT c.active_board_id
   FROM public.campaigns c
  WHERE ((c.id = boards.campaign_id) AND (c.id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)))))));

CREATE POLICY boards_update_gm ON public.boards FOR UPDATE TO authenticated USING (public.is_campaign_gm(campaign_id)) WITH CHECK (public.is_campaign_gm(campaign_id));

ALTER TABLE public.campaign_days ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.campaign_dossiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY campaign_dossiers_select_gm ON public.campaign_dossiers FOR SELECT TO authenticated USING (public.is_campaign_gm(campaign_id));

ALTER TABLE public.campaign_invites ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.campaign_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY campaign_members_select_member ON public.campaign_members FOR SELECT TO authenticated USING ((campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)));

ALTER TABLE public.campaign_seats ENABLE ROW LEVEL SECURITY;

CREATE POLICY campaign_seats_select_member ON public.campaign_seats FOR SELECT TO authenticated USING ((campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)));

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY campaigns_insert_own ON public.campaigns FOR INSERT TO authenticated WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) AND (kind = 'campaign'::text)));

CREATE POLICY campaigns_select_member ON public.campaigns FOR SELECT TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR (id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids))));

CREATE POLICY campaigns_update_owner ON public.campaigns FOR UPDATE TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE public.character_concentration ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.character_wear ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;

CREATE POLICY characters_delete_own ON public.characters FOR DELETE TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY characters_insert_own ON public.characters FOR INSERT TO authenticated WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY characters_select_own ON public.characters FOR SELECT TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY characters_update_own ON public.characters FOR UPDATE TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE public.combatants ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.combats ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fog ENABLE ROW LEVEL SECURITY;

CREATE POLICY fog_select_member ON public.fog FOR SELECT TO authenticated USING (((board_id IN ( SELECT b.id
   FROM public.boards b
  WHERE (b.campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)))) AND ((group_key = 'party'::text) OR (board_id IN ( SELECT b.id
   FROM public.boards b
  WHERE public.is_campaign_gm(b.campaign_id))))));

ALTER TABLE public.game_event_counters ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.game_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY game_events_select_member ON public.game_events FOR SELECT TO authenticated USING (((campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)) AND ((visibility = 'all'::text) OR ((visibility = 'person'::text) AND ((( SELECT auth.uid() AS uid) = actor_user_id) OR (( SELECT auth.uid() AS uid) = audience_user_id))) OR ((visibility = 'gm'::text) AND public.is_campaign_gm(campaign_id)))));

ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY game_sessions_select_member ON public.game_sessions FOR SELECT TO authenticated USING ((campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)));

ALTER TABLE public.gm_combat_proposals ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.gm_proposals ENABLE ROW LEVEL SECURITY;

CREATE POLICY gm_proposals_select_gm ON public.gm_proposals FOR SELECT TO authenticated USING (public.is_campaign_gm(campaign_id));

ALTER TABLE public.homebrew_grants ENABLE ROW LEVEL SECURITY;

CREATE POLICY homebrew_grants_select_owner ON public.homebrew_grants FOR SELECT TO authenticated USING ((character_id IN ( SELECT c.id
   FROM public.characters c
  WHERE (c.owner_id = ( SELECT auth.uid() AS uid)))));

ALTER TABLE public.homebrew_images ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.homebrew_rulings ENABLE ROW LEVEL SECURITY;

CREATE POLICY homebrew_rulings_select_member ON public.homebrew_rulings FOR SELECT TO authenticated USING ((campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)));

ALTER TABLE public.lasting_effects ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.maps ENABLE ROW LEVEL SECURITY;

CREATE POLICY maps_delete_own ON public.maps FOR DELETE TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY maps_insert_own ON public.maps FOR INSERT TO authenticated WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY maps_select_own ON public.maps FOR SELECT TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY maps_update_own ON public.maps FOR UPDATE TO authenticated USING ((owner_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE public.place_townsfolk ENABLE ROW LEVEL SECURITY;

CREATE POLICY place_townsfolk_gm ON public.place_townsfolk TO authenticated USING (public.is_campaign_gm(campaign_id)) WITH CHECK (public.is_campaign_gm(campaign_id));

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated USING ((id = ( SELECT auth.uid() AS uid)));

CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING ((id = ( SELECT auth.uid() AS uid))) WITH CHECK ((id = ( SELECT auth.uid() AS uid)));

ALTER TABLE public.roll_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY roll_secrets_select_reader ON public.roll_secrets FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.rolls r
  WHERE ((r.id = roll_secrets.roll_id) AND (((r.visibility = 'gm'::text) AND public.is_campaign_gm(r.campaign_id)) OR ((r.visibility = 'self'::text) AND (r.actor_id = ( SELECT auth.uid() AS uid))))))));

ALTER TABLE public.rolls ENABLE ROW LEVEL SECURITY;

CREATE POLICY rolls_select_member ON public.rolls FOR SELECT TO authenticated USING ((campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)));

ALTER TABLE public.seat_characters ENABLE ROW LEVEL SECURITY;

CREATE POLICY seat_characters_select_member ON public.seat_characters FOR SELECT TO authenticated USING ((seat_id IN ( SELECT s.id
   FROM public.campaign_seats s
  WHERE (s.campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)))));

ALTER TABLE public.session_notes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.table_notices ENABLE ROW LEVEL SECURITY;

CREATE POLICY table_notices_select_member ON public.table_notices FOR SELECT TO authenticated USING (((campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)) AND ((kind <> 'board'::text) OR public.is_campaign_gm(campaign_id) OR (subject IN ( SELECT c.active_board_id
   FROM public.campaigns c
  WHERE (c.id = table_notices.campaign_id))))));

ALTER TABLE public.token_secrets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.token_walks ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY tokens_select ON public.tokens FOR SELECT TO authenticated USING (((board_id IN ( SELECT b.id
   FROM public.boards b
  WHERE public.is_campaign_gm(b.campaign_id))) OR ((board_id IN ( SELECT b.id
   FROM public.boards b
  WHERE (b.campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)))) AND ((side = 'party'::text) OR ((NOT hidden) AND (visible_to_party OR ((side = 'ambient'::text) AND (ambient_script IS NULL))))))));

ALTER TABLE public.turn_states ENABLE ROW LEVEL SECURITY;

CREATE POLICY turn_states_select_member ON public.turn_states FOR SELECT TO authenticated USING ((campaign_id IN ( SELECT public.my_campaign_ids() AS my_campaign_ids)));


REVOKE ALL ON FUNCTION public.accept_invite(p_token text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.accept_invite(p_token text) TO authenticated;
GRANT ALL ON FUNCTION public.accept_invite(p_token text) TO service_role;

REVOKE ALL ON FUNCTION public.add_ai_companion(p_campaign uuid, p_character uuid, p_schema_version integer, p_data jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.add_ai_companion(p_campaign uuid, p_character uuid, p_schema_version integer, p_data jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.add_ai_companion(p_campaign uuid, p_character uuid, p_schema_version integer, p_data jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.add_seat(p_campaign uuid, p_controller text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.add_seat(p_campaign uuid, p_controller text) TO authenticated;
GRANT ALL ON FUNCTION public.add_seat(p_campaign uuid, p_controller text) TO service_role;

REVOKE ALL ON FUNCTION public.ai_reserve(p_user uuid, p_campaign uuid, p_estimate bigint, p_daily_cap bigint, p_monthly_cap bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ai_reserve(p_user uuid, p_campaign uuid, p_estimate bigint, p_daily_cap bigint, p_monthly_cap bigint) TO service_role;

REVOKE ALL ON FUNCTION public.ai_settle(p_id uuid, p_user uuid, p_model text, p_input_tokens integer, p_output_tokens integer, p_cache_read_tokens integer, p_cache_write_tokens integer, p_cost_microusd bigint, p_duration_ms integer, p_role text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ai_settle(p_id uuid, p_user uuid, p_model text, p_input_tokens integer, p_output_tokens integer, p_cache_read_tokens integer, p_cache_write_tokens integer, p_cost_microusd bigint, p_duration_ms integer, p_role text) TO service_role;

REVOKE ALL ON FUNCTION public.ai_spent(p_user uuid, p_from timestamp with time zone, p_to timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ai_spent(p_user uuid, p_from timestamp with time zone, p_to timestamp with time zone) TO service_role;

REVOKE ALL ON FUNCTION public.append_game_event(p_campaign uuid, p_actor_kind text, p_actor_user uuid, p_actor_seat uuid, p_kind text, p_visibility text, p_audience uuid, p_body jsonb, p_request_key uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.append_game_event(p_campaign uuid, p_actor_kind text, p_actor_user uuid, p_actor_seat uuid, p_kind text, p_visibility text, p_audience uuid, p_body jsonb, p_request_key uuid) TO service_role;

REVOKE ALL ON FUNCTION public.approve_gm_proposal(p_id uuid, p_user uuid, p_blocks jsonb, p_edited boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.approve_gm_proposal(p_id uuid, p_user uuid, p_blocks jsonb, p_edited boolean) TO service_role;

REVOKE ALL ON FUNCTION public.arrives_fallen(p_campaign uuid, p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.arrives_fallen(p_campaign uuid, p_character uuid) TO service_role;

REVOKE ALL ON FUNCTION public.assets_check_insert() FROM PUBLIC;
GRANT ALL ON FUNCTION public.assets_check_insert() TO service_role;

REVOKE ALL ON FUNCTION public.assets_guard_update() FROM PUBLIC;
GRANT ALL ON FUNCTION public.assets_guard_update() TO service_role;

REVOKE ALL ON FUNCTION public.assets_unused(p_owner uuid, p_before timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.assets_unused(p_owner uuid, p_before timestamp with time zone) TO service_role;

REVOKE ALL ON FUNCTION public.assets_unused_among(p_owner uuid, p_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.assets_unused_among(p_owner uuid, p_ids uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.assets_visible(p_user uuid, p_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.assets_visible(p_user uuid, p_ids uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.assign_seat_character(p_seat uuid, p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.assign_seat_character(p_seat uuid, p_character uuid) TO authenticated;
GRANT ALL ON FUNCTION public.assign_seat_character(p_seat uuid, p_character uuid) TO service_role;

REVOKE ALL ON FUNCTION public.board_activate(p_board_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_activate(p_board_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_bars(p_board_id uuid, p_version integer, p_token_id uuid, p_bars jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_bars(p_board_id uuid, p_version integer, p_token_id uuid, p_bars jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_border(p_board_id uuid, p_version integer, p_token_id uuid, p_color text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_border(p_board_id uuid, p_version integer, p_token_id uuid, p_color text) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_cover(p_board_id uuid, p_version integer, p_token_id uuid, p_label text, p_side text, p_real_label text, p_real_side text, p_explored text, p_seen uuid[], p_portrait text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_cover(p_board_id uuid, p_version integer, p_token_id uuid, p_label text, p_side text, p_real_label text, p_real_side text, p_explored text, p_seen uuid[], p_portrait text) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_door(p_board_id uuid, p_version integer, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_door(p_board_id uuid, p_version integer, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_effects(p_campaign uuid, p_board uuid, p_board_version integer, p_request_key uuid, p_tokens jsonb, p_sheets jsonb, p_events jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_effects(p_campaign uuid, p_board uuid, p_board_version integer, p_request_key uuid, p_tokens jsonb, p_sheets jsonb, p_events jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_fog(p_board_id uuid, p_version integer, p_explored text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_fog(p_board_id uuid, p_version integer, p_explored text) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_move(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_move(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_move(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_combat uuid, p_round integer, p_position integer, p_feet integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_move(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_combat uuid, p_round integer, p_position integer, p_feet integer) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_notice_dc(p_board_id uuid, p_version integer, p_token_id uuid, p_dc integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_notice_dc(p_board_id uuid, p_version integer, p_token_id uuid, p_dc integer) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_patch(p_board_id uuid, p_token_id uuid, p_side text, p_hidden boolean, p_label text, p_owner_id uuid, p_version integer, p_explored text, p_seen uuid[], p_hp_current integer, p_hp_max integer, p_conditions text[], p_exhaustion integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_patch(p_board_id uuid, p_token_id uuid, p_side text, p_hidden boolean, p_label text, p_owner_id uuid, p_version integer, p_explored text, p_seen uuid[], p_hp_current integer, p_hp_max integer, p_conditions text[], p_exhaustion integer) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_place_many(p_board_id uuid, p_version integer, p_tokens jsonb, p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_place_many(p_board_id uuid, p_version integer, p_tokens jsonb, p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_remove(p_board_id uuid, p_token_id uuid, p_version integer, p_secret jsonb, p_schema_version integer, p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_remove(p_board_id uuid, p_token_id uuid, p_version integer, p_secret jsonb, p_schema_version integer, p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_remove_many(p_board_id uuid, p_version integer, p_token_ids uuid[], p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_remove_many(p_board_id uuid, p_version integer, p_token_ids uuid[], p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_sight(p_board_id uuid, p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_sight(p_board_id uuid, p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_transfer(p_from uuid, p_from_version integer, p_to uuid, p_to_version integer, p_moves jsonb, p_from_secret jsonb, p_from_schema integer, p_to_secret jsonb, p_to_schema integer, p_from_explored text, p_from_seen uuid[], p_to_explored text, p_to_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_transfer(p_from uuid, p_from_version integer, p_to uuid, p_to_version integer, p_moves jsonb, p_from_secret jsonb, p_from_schema integer, p_to_secret jsonb, p_to_schema integer, p_from_explored text, p_from_seen uuid[], p_to_explored text, p_to_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_walks(p_board_id uuid, p_version integer, p_moves jsonb, p_places jsonb, p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_walks(p_board_id uuid, p_version integer, p_moves jsonb, p_places jsonb, p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_apply_walks_again(p_board_id uuid, p_version integer, p_moves jsonb, p_places jsonb, p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_apply_walks_again(p_board_id uuid, p_version integer, p_moves jsonb, p_places jsonb, p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_create(p_campaign_id uuid, p_name text, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_background_asset_id uuid, p_tokens jsonb, p_explored text, p_source_map_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_create(p_campaign_id uuid, p_name text, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_background_asset_id uuid, p_tokens jsonb, p_explored text, p_source_map_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.board_create_once(p_campaign_id uuid, p_name text, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_background_asset_id uuid, p_tokens jsonb, p_explored text, p_source_map_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_create_once(p_campaign_id uuid, p_name text, p_schema_version integer, p_snapshot jsonb, p_secret jsonb, p_background_asset_id uuid, p_tokens jsonb, p_explored text, p_source_map_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.board_delete(p_board_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_delete(p_board_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.board_delete(p_board_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.board_keep_marks(p_board_id uuid, p_token_id uuid, p_marks jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.board_keep_search(p_board_id uuid, p_token_id uuid, p_marks jsonb, p_bump boolean, p_snapshot jsonb, p_secret jsonb, p_schema_version integer, p_explored text, p_seen uuid[]) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.board_keep_steps(p_board_id uuid, p_token_id uuid, p_zones text[]) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.board_lock_at(p_board_id uuid, p_version integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_lock_at(p_board_id uuid, p_version integer) TO service_role;

REVOKE ALL ON FUNCTION public.board_move_attacked(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_combat uuid, p_round integer, p_position integer, p_feet integer, p_request_key uuid, p_tokens jsonb, p_sheets jsonb, p_spent jsonb, p_events jsonb, p_fell boolean, p_marks jsonb, p_snapshot jsonb, p_secret jsonb, p_schema_version integer, p_steps text[], p_trap jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_move_attacked(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_combat uuid, p_round integer, p_position integer, p_feet integer, p_request_key uuid, p_tokens jsonb, p_sheets jsonb, p_spent jsonb, p_events jsonb, p_fell boolean, p_marks jsonb, p_snapshot jsonb, p_secret jsonb, p_schema_version integer, p_steps text[], p_trap jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.board_move_noticing(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_marks jsonb, p_combat uuid, p_round integer, p_position integer, p_feet integer, p_snapshot jsonb, p_secret jsonb, p_schema_version integer, p_steps text[], p_trap jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_move_noticing(p_board_id uuid, p_token_id uuid, p_x integer, p_y integer, p_version integer, p_explored text, p_seen uuid[], p_marks jsonb, p_combat uuid, p_round integer, p_position integer, p_feet integer, p_snapshot jsonb, p_secret jsonb, p_schema_version integer, p_steps text[], p_trap jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.board_search(p_campaign uuid, p_board uuid, p_board_version integer, p_request_key uuid, p_token_id uuid, p_events jsonb, p_marks jsonb, p_bump boolean, p_combat uuid, p_round integer, p_position integer, p_spent jsonb, p_snapshot jsonb, p_secret jsonb, p_schema_version integer, p_explored text, p_seen uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_search(p_campaign uuid, p_board uuid, p_board_version integer, p_request_key uuid, p_token_id uuid, p_events jsonb, p_marks jsonb, p_bump boolean, p_combat uuid, p_round integer, p_position integer, p_spent jsonb, p_snapshot jsonb, p_secret jsonb, p_schema_version integer, p_explored text, p_seen uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_secret_act(p_board_id uuid, p_zone_id text, p_action text, p_dc integer, p_tokens uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_secret_act(p_board_id uuid, p_zone_id text, p_action text, p_dc integer, p_tokens uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.board_set_route(p_board_id uuid, p_token_id uuid, p_route jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_set_route(p_board_id uuid, p_token_id uuid, p_route jsonb) TO service_role;

GRANT ALL ON FUNCTION public.board_snapshot_is_public(snapshot jsonb) TO anon;
GRANT ALL ON FUNCTION public.board_snapshot_is_public(snapshot jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.board_snapshot_is_public(snapshot jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.board_spring_trap(p_board_id uuid, p_token_id uuid, p_trap jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.board_town(p_board uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_town(p_board uuid) TO authenticated;
GRANT ALL ON FUNCTION public.board_town(p_board uuid) TO service_role;

REVOKE ALL ON FUNCTION public.board_trap_settle(p_board_id uuid, p_zone_id text, p_key uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.board_trap_settle(p_board_id uuid, p_zone_id text, p_key uuid) TO service_role;

REVOKE ALL ON FUNCTION public.boards_limit() FROM PUBLIC;
GRANT ALL ON FUNCTION public.boards_limit() TO service_role;

REVOKE ALL ON FUNCTION public.boards_touch() FROM PUBLIC;
GRANT ALL ON FUNCTION public.boards_touch() TO service_role;

REVOKE ALL ON FUNCTION public.campaign_days_close_short_rest() FROM PUBLIC;
GRANT ALL ON FUNCTION public.campaign_days_close_short_rest() TO service_role;

REVOKE ALL ON FUNCTION public.campaign_end(p_campaign uuid, p_xp integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.campaign_end(p_campaign uuid, p_xp integer) TO authenticated;
GRANT ALL ON FUNCTION public.campaign_end(p_campaign uuid, p_xp integer) TO service_role;

REVOKE ALL ON FUNCTION public.campaign_ending(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.campaign_ending(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.campaign_ending(p_campaign uuid) TO service_role;

GRANT ALL ON FUNCTION public.campaign_seats_clear_characters() TO anon;
GRANT ALL ON FUNCTION public.campaign_seats_clear_characters() TO authenticated;
GRANT ALL ON FUNCTION public.campaign_seats_clear_characters() TO service_role;

GRANT ALL ON FUNCTION public.campaign_seats_limit() TO anon;
GRANT ALL ON FUNCTION public.campaign_seats_limit() TO authenticated;
GRANT ALL ON FUNCTION public.campaign_seats_limit() TO service_role;

REVOKE ALL ON FUNCTION public.campaign_set_current_scene(p_campaign uuid, p_scene uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.campaign_set_current_scene(p_campaign uuid, p_scene uuid) TO authenticated;
GRANT ALL ON FUNCTION public.campaign_set_current_scene(p_campaign uuid, p_scene uuid) TO service_role;

REVOKE ALL ON FUNCTION public.campaigns_add_owner() FROM PUBLIC;
GRANT ALL ON FUNCTION public.campaigns_add_owner() TO service_role;

GRANT ALL ON FUNCTION public.campaigns_limit() TO anon;
GRANT ALL ON FUNCTION public.campaigns_limit() TO authenticated;
GRANT ALL ON FUNCTION public.campaigns_limit() TO service_role;

GRANT ALL ON TABLE public.campaign_seats TO service_role;
GRANT SELECT ON TABLE public.campaign_seats TO authenticated;

REVOKE ALL ON FUNCTION public.cast_seat_character(p_seat public.campaign_seats, p_player uuid, p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cast_seat_character(p_seat public.campaign_seats, p_player uuid, p_character uuid) TO service_role;

REVOKE ALL ON FUNCTION public.character_award(p_campaign uuid, p_request_key uuid, p_sheet jsonb, p_body jsonb, p_caster uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.character_award(p_campaign uuid, p_request_key uuid, p_sheet jsonb, p_body jsonb, p_caster uuid) TO service_role;

REVOKE ALL ON FUNCTION public.character_portrait(p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.character_portrait(p_character uuid) TO authenticated;
GRANT ALL ON FUNCTION public.character_portrait(p_character uuid) TO service_role;

REVOKE ALL ON FUNCTION public.character_set_hit_points(p_character_id uuid, p_current integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.character_set_hit_points(p_character_id uuid, p_current integer) TO service_role;

REVOKE ALL ON FUNCTION public.character_spend_slot(p_character uuid, p_slot jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.character_spend_slot(p_character uuid, p_slot jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.character_use_feature(p_character uuid, p_use jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.character_use_feature(p_character uuid, p_use jsonb) TO service_role;

GRANT ALL ON FUNCTION public.characters_limit() TO anon;
GRANT ALL ON FUNCTION public.characters_limit() TO authenticated;
GRANT ALL ON FUNCTION public.characters_limit() TO service_role;

GRANT ALL ON FUNCTION public.characters_touch() TO anon;
GRANT ALL ON FUNCTION public.characters_touch() TO authenticated;
GRANT ALL ON FUNCTION public.characters_touch() TO service_role;

REVOKE ALL ON FUNCTION public.claim_combat_step(p_campaign uuid, p_lease_seconds integer) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.claim_session_notes(p_campaign uuid, p_min_chars integer, p_max_chars integer, p_lease_seconds integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.claim_session_notes(p_campaign uuid, p_min_chars integer, p_max_chars integer, p_lease_seconds integer) TO service_role;

REVOKE ALL ON FUNCTION public.claim_session_summary(p_campaign uuid, p_number integer, p_lease_seconds integer, p_retry boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.claim_session_summary(p_campaign uuid, p_number integer, p_lease_seconds integer, p_retry boolean) TO service_role;

REVOKE ALL ON FUNCTION public.claim_turn_step(p_campaign uuid, p_lease_seconds integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.claim_turn_step(p_campaign uuid, p_lease_seconds integer) TO service_role;

REVOKE ALL ON FUNCTION public.clean_table_list(p_items text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.clean_table_list(p_items text[]) TO authenticated;
GRANT ALL ON FUNCTION public.clean_table_list(p_items text[]) TO service_role;

REVOKE ALL ON FUNCTION public.close_idle_session(p_campaign uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_advance(p_combat uuid, p_round integer, p_position integer, p_next_round integer, p_next_position integer, p_events jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.combat_advance(p_combat uuid, p_round integer, p_position integer, p_next_round integer, p_next_position integer, p_events jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.combat_append_events(p_campaign uuid, p_events jsonb, p_key uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_apply(p_combat uuid, p_round integer, p_position integer, p_request_key uuid, p_board uuid, p_board_version integer, p_tokens jsonb, p_sheets jsonb, p_spent jsonb, p_events jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.combat_apply(p_combat uuid, p_round integer, p_position integer, p_request_key uuid, p_board uuid, p_board_version integer, p_tokens jsonb, p_sheets jsonb, p_spent jsonb, p_events jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.combat_begin(p_campaign uuid, p_board uuid, p_combatants jsonb, p_events jsonb, p_started_by uuid, p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.combat_begin(p_campaign uuid, p_board uuid, p_combatants jsonb, p_events jsonb, p_started_by uuid, p_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.combat_close_short_rest() FROM PUBLIC;
GRANT ALL ON FUNCTION public.combat_close_short_rest() TO service_role;

REVOKE ALL ON FUNCTION public.combat_enter_turn(p_combat uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_finish(p_combat uuid, p_events jsonb, p_ended text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.combat_finish(p_combat uuid, p_events jsonb, p_ended text[]) TO service_role;

REVOKE ALL ON FUNCTION public.combat_hold_reaction(p_combat uuid, p_token_id uuid, p_hold boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.combat_hold_reaction(p_combat uuid, p_token_id uuid, p_hold boolean) TO service_role;

REVOKE ALL ON FUNCTION public.combat_join(p_combat uuid, p_round integer, p_position integer, p_combatants jsonb, p_events jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.combat_join(p_combat uuid, p_round integer, p_position integer, p_combatants jsonb, p_events jsonb) TO service_role;

GRANT ALL ON TABLE public.combats TO service_role;

REVOKE ALL ON FUNCTION public.combat_lock(p_combat uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_reopen_if_asked(p_campaign uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_set_combatants(p_combat uuid, p_combatants jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_slot_controller(p_combat uuid, p_position integer) FROM PUBLIC;

GRANT ALL ON TABLE public.turn_states TO service_role;

GRANT SELECT(campaign_id) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(round) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(phase) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(gm_step) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(opened_by) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(opened_seq) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(answered_seq) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(companion_after) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(acting_seat_id) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(attempts) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(retry_at) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(last_error) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(busy_until) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(updated_at) ON TABLE public.turn_states TO authenticated;

GRANT SELECT(combat_id) ON TABLE public.turn_states TO authenticated;

REVOKE ALL ON FUNCTION public.combat_step_kind(p_state public.turn_states, p_combat public.combats) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_turn_user_acts(p_campaign uuid, p_user uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_write_sheets(p_board uuid, p_sheets jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combat_write_tokens(p_board uuid, p_tokens jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.combats_released() FROM PUBLIC;
GRANT ALL ON FUNCTION public.combats_released() TO service_role;

REVOKE ALL ON FUNCTION public.combats_touch() FROM PUBLIC;
GRANT ALL ON FUNCTION public.combats_touch() TO service_role;

REVOKE ALL ON FUNCTION public.concentration_drop(p_token uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.concentration_drop(p_token uuid) TO service_role;

REVOKE ALL ON FUNCTION public.concentration_mark() FROM PUBLIC;
GRANT ALL ON FUNCTION public.concentration_mark() TO service_role;

REVOKE ALL ON FUNCTION public.concentration_saved(p_campaign uuid, p_request_key uuid, p_token uuid, p_kept boolean, p_events jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.concentration_saved(p_campaign uuid, p_request_key uuid, p_token uuid, p_kept boolean, p_events jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.concentration_unmarked() FROM PUBLIC;
GRANT ALL ON FUNCTION public.concentration_unmarked() TO service_role;

REVOKE ALL ON FUNCTION public.create_gm_proposal(p_campaign uuid, p_board uuid, p_user uuid, p_input text, p_blocks jsonb, p_calls jsonb, p_names jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_gm_proposal(p_campaign uuid, p_board uuid, p_user uuid, p_input text, p_blocks jsonb, p_calls jsonb, p_names jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.create_invite(p_seat uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_invite(p_seat uuid) TO authenticated;
GRANT ALL ON FUNCTION public.create_invite(p_seat uuid) TO service_role;

REVOKE ALL ON FUNCTION public.default_display_name() FROM PUBLIC;
GRANT ALL ON FUNCTION public.default_display_name() TO service_role;

REVOKE ALL ON FUNCTION public.delete_account_of(p_user uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_account_of(p_user uuid) TO service_role;

REVOKE ALL ON FUNCTION public.delete_campaign(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_campaign(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.delete_campaign(p_campaign uuid) TO service_role;

REVOKE ALL ON FUNCTION public.discard_gm_proposal(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.discard_gm_proposal(p_id uuid) TO service_role;
GRANT ALL ON FUNCTION public.discard_gm_proposal(p_id uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.dossier_save(p_campaign uuid, p_data jsonb, p_version integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dossier_save(p_campaign uuid, p_data jsonb, p_version integer) TO authenticated;
GRANT ALL ON FUNCTION public.dossier_save(p_campaign uuid, p_data jsonb, p_version integer) TO service_role;

REVOKE ALL ON FUNCTION public.drop_seat_member(p_campaign uuid, p_user uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.drop_seat_member(p_campaign uuid, p_user uuid) TO service_role;

REVOKE ALL ON FUNCTION public.end_gm_answer(p_campaign uuid, p_round bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.end_gm_answer(p_campaign uuid, p_round bigint) TO authenticated;

GRANT ALL ON FUNCTION public.is_table_list(p_items text[]) TO anon;
GRANT ALL ON FUNCTION public.is_table_list(p_items text[]) TO authenticated;
GRANT ALL ON FUNCTION public.is_table_list(p_items text[]) TO service_role;

GRANT ALL ON TABLE public.campaigns TO service_role;
GRANT SELECT ON TABLE public.campaigns TO authenticated;

GRANT INSERT(id) ON TABLE public.campaigns TO authenticated;

GRANT INSERT(title),UPDATE(title) ON TABLE public.campaigns TO authenticated;

GRANT INSERT(profile_id) ON TABLE public.campaigns TO authenticated;

GRANT INSERT(kind) ON TABLE public.campaigns TO authenticated;

REVOKE ALL ON FUNCTION public.ensure_sandbox(p_profile_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ensure_sandbox(p_profile_id text) TO authenticated;
GRANT ALL ON FUNCTION public.ensure_sandbox(p_profile_id text) TO service_role;

REVOKE ALL ON FUNCTION public.export_assets() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_assets() TO authenticated;
GRANT ALL ON FUNCTION public.export_assets() TO service_role;

REVOKE ALL ON FUNCTION public.export_campaigns() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_campaigns() TO authenticated;
GRANT ALL ON FUNCTION public.export_campaigns() TO service_role;

REVOKE ALL ON FUNCTION public.export_character_wear() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_character_wear() TO authenticated;
GRANT ALL ON FUNCTION public.export_character_wear() TO service_role;

REVOKE ALL ON FUNCTION public.export_dossiers() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_dossiers() TO authenticated;
GRANT ALL ON FUNCTION public.export_dossiers() TO service_role;

REVOKE ALL ON FUNCTION public.export_game_events() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_game_events() TO authenticated;
GRANT ALL ON FUNCTION public.export_game_events() TO service_role;

REVOKE ALL ON FUNCTION public.export_game_sessions() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_game_sessions() TO authenticated;
GRANT ALL ON FUNCTION public.export_game_sessions() TO service_role;

GRANT ALL ON TABLE public.gm_proposals TO service_role;
GRANT SELECT ON TABLE public.gm_proposals TO authenticated;

REVOKE ALL ON FUNCTION public.export_gm_proposals() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_gm_proposals() TO authenticated;
GRANT ALL ON FUNCTION public.export_gm_proposals() TO service_role;

REVOKE ALL ON FUNCTION public.export_roll_secrets() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_roll_secrets() TO authenticated;
GRANT ALL ON FUNCTION public.export_roll_secrets() TO service_role;

REVOKE ALL ON FUNCTION public.export_rolls() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_rolls() TO authenticated;
GRANT ALL ON FUNCTION public.export_rolls() TO service_role;

REVOKE ALL ON FUNCTION public.export_seats() FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_seats() TO authenticated;
GRANT ALL ON FUNCTION public.export_seats() TO service_role;

REVOKE ALL ON FUNCTION public.fail_session_summary(p_campaign uuid, p_number integer, p_lease uuid, p_error text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.fail_session_summary(p_campaign uuid, p_number integer, p_lease uuid, p_error text) TO service_role;

REVOKE ALL ON FUNCTION public.fail_turn_step(p_campaign uuid, p_lease uuid, p_error text, p_retryable boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.fail_turn_step(p_campaign uuid, p_lease uuid, p_error text, p_retryable boolean) TO service_role;

REVOKE ALL ON FUNCTION public.finish_session_notes(p_session uuid, p_lease uuid, p_text text, p_up_to bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.finish_session_notes(p_session uuid, p_lease uuid, p_text text, p_up_to bigint) TO service_role;

REVOKE ALL ON FUNCTION public.finish_session_summary(p_campaign uuid, p_number integer, p_lease uuid, p_summary text, p_summary_gm text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.finish_session_summary(p_campaign uuid, p_number integer, p_lease uuid, p_summary text, p_summary_gm text) TO service_role;

REVOKE ALL ON FUNCTION public.finish_turn_step(p_campaign uuid, p_lease uuid, p_events jsonb, p_proposal uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.finish_turn_step(p_campaign uuid, p_lease uuid, p_events jsonb, p_proposal uuid) TO service_role;

REVOKE ALL ON FUNCTION public.fog_union(p_stored text, p_seen text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.fog_union(p_stored text, p_seen text) TO service_role;

GRANT ALL ON FUNCTION public.game_event_body_ok(p_kind text, p_body jsonb) TO anon;
GRANT ALL ON FUNCTION public.game_event_body_ok(p_kind text, p_body jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.game_event_body_ok(p_kind text, p_body jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.game_event_cells_ok(p_value jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_event_cells_ok(p_value jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.game_event_int_between(p_value jsonb, p_min integer, p_max integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_event_int_between(p_value jsonb, p_min integer, p_max integer) TO service_role;

GRANT ALL ON FUNCTION public.game_event_integer(p_value jsonb) TO anon;
GRANT ALL ON FUNCTION public.game_event_integer(p_value jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.game_event_integer(p_value jsonb) TO service_role;

GRANT ALL ON FUNCTION public.game_event_needs_ok(p_value jsonb) TO anon;
GRANT ALL ON FUNCTION public.game_event_needs_ok(p_value jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.game_event_needs_ok(p_value jsonb) TO service_role;

GRANT ALL ON FUNCTION public.game_event_rested_ok(p_value jsonb) TO anon;
GRANT ALL ON FUNCTION public.game_event_rested_ok(p_value jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.game_event_rested_ok(p_value jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.game_event_sig_ok(p_value jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_event_sig_ok(p_value jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.game_event_slug_ok(p_value jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_event_slug_ok(p_value jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.game_event_text_ok(p_value jsonb, p_min integer, p_max integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_event_text_ok(p_value jsonb, p_min integer, p_max integer) TO service_role;

REVOKE ALL ON FUNCTION public.game_event_uuid_ok(p_value jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_event_uuid_ok(p_value jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.game_events_append_only() FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_events_append_only() TO service_role;

REVOKE ALL ON FUNCTION public.game_session_gm_summary(p_campaign uuid, p_number integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_session_gm_summary(p_campaign uuid, p_number integer) TO authenticated;
GRANT ALL ON FUNCTION public.game_session_gm_summary(p_campaign uuid, p_number integer) TO service_role;

GRANT ALL ON TABLE public.game_sessions TO service_role;

GRANT SELECT(id) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(campaign_id) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(number) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(started_at) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(ended_at) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(from_seq) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(to_seq) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(summary) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(summary_state) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(summary_error) ON TABLE public.game_sessions TO authenticated;

GRANT SELECT(summary_by_hand) ON TABLE public.game_sessions TO authenticated;

REVOKE ALL ON FUNCTION public.game_session_json(p_session public.game_sessions) FROM PUBLIC;
GRANT ALL ON FUNCTION public.game_session_json(p_session public.game_sessions) TO service_role;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT ALL ON FUNCTION public.handle_new_user() TO service_role;

REVOKE ALL ON FUNCTION public.heal_seat_character(p_seat uuid, p_character uuid, p_hit_points integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.heal_seat_character(p_seat uuid, p_character uuid, p_hit_points integer) TO authenticated;
GRANT ALL ON FUNCTION public.heal_seat_character(p_seat uuid, p_character uuid, p_hit_points integer) TO service_role;

REVOKE ALL ON FUNCTION public.homebrew_give(p_campaign uuid, p_character uuid, p_grant uuid, p_item jsonb, p_content text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.homebrew_give(p_campaign uuid, p_character uuid, p_grant uuid, p_item jsonb, p_content text) TO service_role;

REVOKE ALL ON FUNCTION public.homebrew_grant(p_campaign uuid, p_character uuid, p_item jsonb, p_content text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.homebrew_grant(p_campaign uuid, p_character uuid, p_item jsonb, p_content text) TO authenticated;
GRANT ALL ON FUNCTION public.homebrew_grant(p_campaign uuid, p_character uuid, p_item jsonb, p_content text) TO service_role;

REVOKE ALL ON FUNCTION public.homebrew_grant_close(p_grant uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.homebrew_grant_close(p_grant uuid) TO authenticated;
GRANT ALL ON FUNCTION public.homebrew_grant_close(p_grant uuid) TO service_role;

REVOKE ALL ON FUNCTION public.homebrew_image_ids(p_items jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.homebrew_image_ids(p_items jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.homebrew_images_follow() FROM PUBLIC;
GRANT ALL ON FUNCTION public.homebrew_images_follow() TO service_role;

REVOKE ALL ON FUNCTION public.homebrew_images_sync(p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.homebrew_images_sync(p_character uuid) TO service_role;

REVOKE ALL ON FUNCTION public.homebrew_rule(p_campaign uuid, p_character uuid, p_item text, p_content text, p_verdict text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.homebrew_rule(p_campaign uuid, p_character uuid, p_item text, p_content text, p_verdict text) TO authenticated;
GRANT ALL ON FUNCTION public.homebrew_rule(p_campaign uuid, p_character uuid, p_item text, p_content text, p_verdict text) TO service_role;

GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,MAINTAIN,UPDATE ON TABLE public.rolls TO service_role;
GRANT SELECT ON TABLE public.rolls TO authenticated;

REVOKE ALL ON FUNCTION public.insert_hidden_roll(p_roll jsonb, p_secret jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.insert_hidden_roll(p_roll jsonb, p_secret jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.is_campaign_gm(c uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_campaign_gm(c uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_campaign_gm(c uuid) TO service_role;

REVOKE ALL ON FUNCTION public.is_campaign_member(c uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_campaign_member(c uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_campaign_member(c uuid) TO service_role;

REVOKE ALL ON FUNCTION public.lasting_effect_ends() FROM PUBLIC;
GRANT ALL ON FUNCTION public.lasting_effect_ends() TO service_role;

REVOKE ALL ON FUNCTION public.lasting_effect_keep(p_token uuid, p_effect jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.lasting_effect_keep(p_token uuid, p_effect jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.lasting_effect_replaced() FROM PUBLIC;
GRANT ALL ON FUNCTION public.lasting_effect_replaced() TO service_role;

REVOKE ALL ON FUNCTION public.leave_campaign(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.leave_campaign(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.leave_campaign(p_campaign uuid) TO service_role;

REVOKE ALL ON FUNCTION public.leave_seat(p_seat uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.leave_seat(p_seat uuid) TO authenticated;
GRANT ALL ON FUNCTION public.leave_seat(p_seat uuid) TO service_role;

REVOKE ALL ON FUNCTION public.list_castable_characters(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_castable_characters(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.list_castable_characters(p_campaign uuid) TO service_role;

REVOKE ALL ON FUNCTION public.list_my_campaigns() FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_my_campaigns() TO authenticated;
GRANT ALL ON FUNCTION public.list_my_campaigns() TO service_role;

REVOKE ALL ON FUNCTION public.list_seats(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_seats(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.list_seats(p_campaign uuid) TO service_role;

GRANT ALL ON FUNCTION public.maps_limit() TO anon;
GRANT ALL ON FUNCTION public.maps_limit() TO authenticated;
GRANT ALL ON FUNCTION public.maps_limit() TO service_role;

GRANT ALL ON FUNCTION public.maps_touch() TO anon;
GRANT ALL ON FUNCTION public.maps_touch() TO authenticated;
GRANT ALL ON FUNCTION public.maps_touch() TO service_role;

REVOKE ALL ON FUNCTION public.my_campaign_ids() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_campaign_ids() TO authenticated;
GRANT ALL ON FUNCTION public.my_campaign_ids() TO service_role;

REVOKE ALL ON FUNCTION public.open_next_session(p_campaign uuid, p_actor_kind text, p_actor_user uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.party_character(p_character_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.party_character(p_character_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.party_character(p_character_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.pick_seat_character(p_seat uuid, p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.pick_seat_character(p_seat uuid, p_character uuid) TO authenticated;
GRANT ALL ON FUNCTION public.pick_seat_character(p_seat uuid, p_character uuid) TO service_role;

REVOKE ALL ON FUNCTION public.place_townsfolk_limit() FROM PUBLIC;
GRANT ALL ON FUNCTION public.place_townsfolk_limit() TO service_role;

REVOKE ALL ON FUNCTION public.release_seat(p_seat uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.release_seat(p_seat uuid) TO authenticated;
GRANT ALL ON FUNCTION public.release_seat(p_seat uuid) TO service_role;

REVOKE ALL ON FUNCTION public.remove_seat(p_seat uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.remove_seat(p_seat uuid) TO authenticated;
GRANT ALL ON FUNCTION public.remove_seat(p_seat uuid) TO service_role;

REVOKE ALL ON FUNCTION public.reopen_campaign() FROM PUBLIC;
GRANT ALL ON FUNCTION public.reopen_campaign() TO service_role;

REVOKE ALL ON FUNCTION public.rest_apply(p_campaign uuid, p_request_key uuid, p_day integer, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.rest_apply(p_campaign uuid, p_request_key uuid, p_day integer, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.rest_break(p_campaign uuid, p_request_key uuid, p_day integer, p_window jsonb, p_event jsonb, p_recovers jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.rest_break(p_campaign uuid, p_request_key uuid, p_day integer, p_window jsonb, p_event jsonb, p_recovers jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.rest_long(p_campaign uuid, p_request_key uuid, p_day integer, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb, p_rested uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.rest_long(p_campaign uuid, p_request_key uuid, p_day integer, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb, p_rested uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.rest_needs(p_campaign uuid, p_mode text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.rest_needs(p_campaign uuid, p_mode text) TO service_role;

REVOKE ALL ON FUNCTION public.rest_short(p_campaign uuid, p_request_key uuid, p_day integer, p_window jsonb, p_event jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.rest_short(p_campaign uuid, p_request_key uuid, p_day integer, p_window jsonb, p_event jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.rest_sleep(p_campaign uuid, p_on boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.rest_sleep(p_campaign uuid, p_on boolean) TO service_role;

REVOKE ALL ON FUNCTION public.rest_spend(p_campaign uuid, p_request_key uuid, p_character uuid, p_sides integer, p_limit integer, p_heal integer, p_max integer, p_event jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.rest_spend(p_campaign uuid, p_request_key uuid, p_character uuid, p_sides integer, p_limit integer, p_heal integer, p_max integer, p_event jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.retry_turn(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.retry_turn(p_campaign uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.reveal_roll(p_roll_id uuid, p_user_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reveal_roll(p_roll_id uuid, p_user_id uuid) TO service_role;

GRANT ALL ON FUNCTION public.roll_commitment(p_id uuid, p_spec text, p_outcome_text text, p_salt text) TO anon;
GRANT ALL ON FUNCTION public.roll_commitment(p_id uuid, p_spec text, p_outcome_text text, p_salt text) TO authenticated;
GRANT ALL ON FUNCTION public.roll_commitment(p_id uuid, p_spec text, p_outcome_text text, p_salt text) TO service_role;

GRANT ALL ON FUNCTION public.roll_preimage_field(p_text text) TO anon;
GRANT ALL ON FUNCTION public.roll_preimage_field(p_text text) TO authenticated;
GRANT ALL ON FUNCTION public.roll_preimage_field(p_text text) TO service_role;

REVOKE ALL ON FUNCTION public.roll_secrets_guard() FROM PUBLIC;
GRANT ALL ON FUNCTION public.roll_secrets_guard() TO service_role;

REVOKE ALL ON FUNCTION public.roll_secrets_no_delete() FROM PUBLIC;
GRANT ALL ON FUNCTION public.roll_secrets_no_delete() TO service_role;

REVOKE ALL ON FUNCTION public.rolls_check_insert() FROM PUBLIC;
GRANT ALL ON FUNCTION public.rolls_check_insert() TO service_role;

REVOKE ALL ON FUNCTION public.rolls_immutable() FROM PUBLIC;
GRANT ALL ON FUNCTION public.rolls_immutable() TO service_role;

REVOKE ALL ON FUNCTION public.rolls_no_delete() FROM PUBLIC;
GRANT ALL ON FUNCTION public.rolls_no_delete() TO service_role;

REVOKE ALL ON FUNCTION public.rolls_no_truncate() FROM PUBLIC;
GRANT ALL ON FUNCTION public.rolls_no_truncate() TO service_role;

REVOKE ALL ON FUNCTION public.runs_character_table(p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.runs_character_table(p_character uuid) TO service_role;

REVOKE ALL ON FUNCTION public.session_close_idle(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.session_close_idle(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.session_close_idle(p_campaign uuid) TO service_role;

REVOKE ALL ON FUNCTION public.session_end(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.session_end(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.session_end(p_campaign uuid) TO service_role;

REVOKE ALL ON FUNCTION public.session_resume(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.session_resume(p_campaign uuid) TO service_role;

REVOKE ALL ON FUNCTION public.session_start(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.session_start(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.session_start(p_campaign uuid) TO service_role;

REVOKE ALL ON FUNCTION public.session_summary_edit(p_campaign uuid, p_number integer, p_summary text, p_summary_gm text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.session_summary_edit(p_campaign uuid, p_number integer, p_summary text, p_summary_gm text) TO authenticated;

REVOKE ALL ON FUNCTION public.session_summary_lines(p_campaign uuid, p_from bigint, p_to bigint, p_reader text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.session_summary_lines(p_campaign uuid, p_from bigint, p_to bigint, p_reader text) TO service_role;

REVOKE ALL ON FUNCTION public.set_campaign_settings(p_campaign uuid, p_play_mode text, p_gm_mode text, p_lines text[], p_veils text[], p_romance boolean, p_distance_unit text, p_reply_length text, p_bar_colors text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_campaign_settings(p_campaign uuid, p_play_mode text, p_gm_mode text, p_lines text[], p_veils text[], p_romance boolean, p_distance_unit text, p_reply_length text, p_bar_colors text[]) TO authenticated;
GRANT ALL ON FUNCTION public.set_campaign_settings(p_campaign uuid, p_play_mode text, p_gm_mode text, p_lines text[], p_veils text[], p_romance boolean, p_distance_unit text, p_reply_length text, p_bar_colors text[]) TO service_role;

REVOKE ALL ON FUNCTION public.set_character_portrait(p_character uuid, p_asset uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_character_portrait(p_character uuid, p_asset uuid) TO authenticated;
GRANT ALL ON FUNCTION public.set_character_portrait(p_character uuid, p_asset uuid) TO service_role;

REVOKE ALL ON FUNCTION public.set_physical_dice(p_campaign uuid, p_enabled boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_physical_dice(p_campaign uuid, p_enabled boolean) TO authenticated;
GRANT ALL ON FUNCTION public.set_physical_dice(p_campaign uuid, p_enabled boolean) TO service_role;

REVOKE ALL ON FUNCTION public.set_principal_character(p_seat uuid, p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_principal_character(p_seat uuid, p_character uuid) TO authenticated;
GRANT ALL ON FUNCTION public.set_principal_character(p_seat uuid, p_character uuid) TO service_role;

REVOKE ALL ON FUNCTION public.table_die_colors(p_campaign uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_die_colors(p_campaign uuid) TO authenticated;
GRANT ALL ON FUNCTION public.table_die_colors(p_campaign uuid) TO service_role;

REVOKE ALL ON FUNCTION public.table_notice(p_campaign uuid, p_kind text, p_subject uuid, p_version bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice(p_campaign uuid, p_kind text, p_subject uuid, p_version bigint) TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_active_board() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_active_board() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_board() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_board() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_board_gone() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_board_gone() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_castings() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_castings() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_combat() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_combat() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_days() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_days() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_events() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_events() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_rolls() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_rolls() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_seats() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_seats() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_sessions() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_sessions() TO service_role;

REVOKE ALL ON FUNCTION public.table_notice_turn() FROM PUBLIC;
GRANT ALL ON FUNCTION public.table_notice_turn() TO service_role;

REVOKE ALL ON FUNCTION public.take_seat(p_seat uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.take_seat(p_seat uuid) TO authenticated;
GRANT ALL ON FUNCTION public.take_seat(p_seat uuid) TO service_role;

GRANT ALL ON FUNCTION public.token_bars_valid(p_bars jsonb) TO anon;
GRANT ALL ON FUNCTION public.token_bars_valid(p_bars jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.token_bars_valid(p_bars jsonb) TO service_role;

GRANT ALL ON FUNCTION public.token_conditions_valid(p_conditions text[]) TO anon;
GRANT ALL ON FUNCTION public.token_conditions_valid(p_conditions text[]) TO authenticated;
GRANT ALL ON FUNCTION public.token_conditions_valid(p_conditions text[]) TO service_role;

REVOKE ALL ON FUNCTION public.tokens_limit() FROM PUBLIC;
GRANT ALL ON FUNCTION public.tokens_limit() TO service_role;

REVOKE ALL ON FUNCTION public.tokens_remove_copies() FROM PUBLIC;
GRANT ALL ON FUNCTION public.tokens_remove_copies() TO service_role;

REVOKE ALL ON FUNCTION public.tokens_touch_board() FROM PUBLIC;
GRANT ALL ON FUNCTION public.tokens_touch_board() TO service_role;

REVOKE ALL ON FUNCTION public.turn_continue(p_campaign uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_enter_companions(p_campaign uuid, p_answered bigint) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_leave_to_players(p_campaign uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_mark_answered(p_campaign uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_next_companion(p_campaign uuid, p_after integer) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_open(p_campaign uuid, p_user uuid, p_seq bigint) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_open_on_action() FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_opens_round(p_campaign uuid, p_user uuid, p_kind text, p_body jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_record_failure(p_campaign uuid, p_error text, p_retryable boolean) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_release_step(p_campaign uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_settle(p_campaign uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_start_round(p_campaign uuid, p_user uuid, p_seq bigint) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_state_lock(p_campaign uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.turn_step_mode(p_state public.turn_states) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.unassign_seat_character(p_seat uuid, p_character uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.unassign_seat_character(p_seat uuid, p_character uuid) TO authenticated;
GRANT ALL ON FUNCTION public.unassign_seat_character(p_seat uuid, p_character uuid) TO service_role;

GRANT ALL ON TABLE public.ai_calls TO service_role;
GRANT SELECT ON TABLE public.ai_calls TO authenticated;

GRANT ALL ON TABLE public.assets TO service_role;

GRANT SELECT(id) ON TABLE public.assets TO authenticated;

GRANT SELECT(owner_id) ON TABLE public.assets TO authenticated;

GRANT SELECT(kind) ON TABLE public.assets TO authenticated;

GRANT SELECT(bytes) ON TABLE public.assets TO authenticated;

GRANT SELECT(width) ON TABLE public.assets TO authenticated;

GRANT SELECT(height) ON TABLE public.assets TO authenticated;

GRANT SELECT(status) ON TABLE public.assets TO authenticated;

GRANT SELECT(created_at) ON TABLE public.assets TO authenticated;

GRANT ALL ON TABLE public.board_secret_marks TO service_role;

GRANT ALL ON TABLE public.board_secret_states TO service_role;

GRANT ALL ON TABLE public.board_secrets TO service_role;
GRANT SELECT ON TABLE public.board_secrets TO authenticated;

GRANT ALL ON TABLE public.boards TO service_role;
GRANT SELECT,DELETE ON TABLE public.boards TO authenticated;

GRANT INSERT(id) ON TABLE public.boards TO authenticated;

GRANT INSERT(campaign_id) ON TABLE public.boards TO authenticated;

GRANT INSERT(map_snapshot),UPDATE(map_snapshot) ON TABLE public.boards TO authenticated;

GRANT INSERT(schema_version),UPDATE(schema_version) ON TABLE public.boards TO authenticated;

GRANT INSERT(background_asset_id),UPDATE(background_asset_id) ON TABLE public.boards TO authenticated;

GRANT ALL ON TABLE public.campaign_days TO service_role;

GRANT ALL ON TABLE public.campaign_dossiers TO service_role;
GRANT SELECT ON TABLE public.campaign_dossiers TO authenticated;

GRANT ALL ON TABLE public.campaign_invites TO service_role;

GRANT ALL ON TABLE public.campaign_members TO service_role;
GRANT SELECT ON TABLE public.campaign_members TO authenticated;

GRANT ALL ON TABLE public.character_concentration TO service_role;

GRANT ALL ON TABLE public.character_wear TO service_role;

GRANT ALL ON TABLE public.characters TO service_role;
GRANT SELECT,DELETE ON TABLE public.characters TO authenticated;

GRANT INSERT(id) ON TABLE public.characters TO authenticated;

GRANT INSERT(profile_id) ON TABLE public.characters TO authenticated;

GRANT INSERT(schema_version),UPDATE(schema_version) ON TABLE public.characters TO authenticated;

GRANT INSERT(data),UPDATE(data) ON TABLE public.characters TO authenticated;

GRANT ALL ON TABLE public.combatants TO service_role;

GRANT ALL ON TABLE public.fog TO service_role;
GRANT SELECT ON TABLE public.fog TO authenticated;

GRANT ALL ON TABLE public.game_event_counters TO service_role;

GRANT ALL ON TABLE public.game_events TO service_role;

GRANT SELECT(campaign_id) ON TABLE public.game_events TO authenticated;

GRANT SELECT(seq) ON TABLE public.game_events TO authenticated;

GRANT SELECT(actor_kind) ON TABLE public.game_events TO authenticated;

GRANT SELECT(actor_user_id) ON TABLE public.game_events TO authenticated;

GRANT SELECT(actor_seat_id) ON TABLE public.game_events TO authenticated;

GRANT SELECT(kind) ON TABLE public.game_events TO authenticated;

GRANT SELECT(visibility) ON TABLE public.game_events TO authenticated;

GRANT SELECT(body) ON TABLE public.game_events TO authenticated;

GRANT SELECT(created_at) ON TABLE public.game_events TO authenticated;

GRANT ALL ON TABLE public.gm_combat_proposals TO service_role;

GRANT ALL ON TABLE public.homebrew_grants TO service_role;
GRANT SELECT ON TABLE public.homebrew_grants TO authenticated;

GRANT ALL ON TABLE public.homebrew_images TO service_role;

GRANT ALL ON TABLE public.homebrew_rulings TO service_role;
GRANT SELECT ON TABLE public.homebrew_rulings TO authenticated;

GRANT ALL ON TABLE public.lasting_effects TO service_role;

GRANT ALL ON TABLE public.maps TO service_role;
GRANT SELECT,DELETE ON TABLE public.maps TO authenticated;

GRANT INSERT(id) ON TABLE public.maps TO authenticated;

GRANT INSERT(name),UPDATE(name) ON TABLE public.maps TO authenticated;

GRANT INSERT(schema_version),UPDATE(schema_version) ON TABLE public.maps TO authenticated;

GRANT INSERT(data),UPDATE(data) ON TABLE public.maps TO authenticated;

GRANT INSERT(background_asset_id),UPDATE(background_asset_id) ON TABLE public.maps TO authenticated;

GRANT ALL ON TABLE public.place_townsfolk TO service_role;
GRANT SELECT,INSERT,UPDATE ON TABLE public.place_townsfolk TO authenticated;

GRANT ALL ON TABLE public.profiles TO service_role;
GRANT SELECT ON TABLE public.profiles TO authenticated;

GRANT UPDATE(display_name) ON TABLE public.profiles TO authenticated;

GRANT UPDATE(die_color) ON TABLE public.profiles TO authenticated;

GRANT SELECT,INSERT,REFERENCES,TRIGGER,MAINTAIN,UPDATE ON TABLE public.roll_secrets TO service_role;
GRANT SELECT ON TABLE public.roll_secrets TO authenticated;

GRANT ALL ON TABLE public.seat_characters TO service_role;
GRANT SELECT ON TABLE public.seat_characters TO authenticated;

GRANT ALL ON TABLE public.session_notes TO service_role;

GRANT ALL ON TABLE public.table_notices TO service_role;
GRANT SELECT ON TABLE public.table_notices TO authenticated;

GRANT ALL ON SEQUENCE public.table_notices_id_seq TO anon;
GRANT ALL ON SEQUENCE public.table_notices_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.table_notices_id_seq TO service_role;

GRANT ALL ON TABLE public.token_secrets TO service_role;

GRANT ALL ON TABLE public.token_walks TO service_role;

GRANT ALL ON TABLE public.tokens TO service_role;

GRANT SELECT(id) ON TABLE public.tokens TO authenticated;

GRANT SELECT(board_id) ON TABLE public.tokens TO authenticated;

GRANT SELECT(side) ON TABLE public.tokens TO authenticated;

GRANT SELECT(owner_id) ON TABLE public.tokens TO authenticated;

GRANT SELECT(character_id) ON TABLE public.tokens TO authenticated;

GRANT SELECT(x) ON TABLE public.tokens TO authenticated;

GRANT SELECT(y) ON TABLE public.tokens TO authenticated;

GRANT SELECT(size) ON TABLE public.tokens TO authenticated;

GRANT SELECT(category) ON TABLE public.tokens TO authenticated;

GRANT SELECT(label) ON TABLE public.tokens TO authenticated;

GRANT SELECT(speed_feet) ON TABLE public.tokens TO authenticated;

GRANT SELECT(light) ON TABLE public.tokens TO authenticated;

GRANT SELECT(visible_to_party) ON TABLE public.tokens TO authenticated;

GRANT SELECT(hidden) ON TABLE public.tokens TO authenticated;

GRANT SELECT(ambient_script) ON TABLE public.tokens TO authenticated;

GRANT SELECT(darkvision_feet) ON TABLE public.tokens TO authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end
$$;
alter publication supabase_realtime add table public.table_notices;

alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

reset check_function_bodies;
