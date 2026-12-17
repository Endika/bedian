-- A chat message may name the token that speaks, so two characters with the same name do not get
-- mixed up. The body check accepts an optional `token_id` (a UUID); the function that records a
-- person's message accepts it only for a party token of this campaign's boards that the person owns,
-- or any party token for the game master.

create or replace function public.game_event_body_ok(p_kind text, p_body jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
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
      else false
    end,
    false
  );
$$;

create or replace function public.append_game_event(
  p_campaign uuid,
  p_actor_kind text,
  p_actor_user uuid,
  p_actor_seat uuid,
  p_kind text,
  p_visibility text,
  p_audience uuid,
  p_body jsonb,
  p_request_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
$$;
