-- The end of an adventure: whoever runs the table ends it once, and every character that plays there gets the same
-- experience. The table goes on working afterwards: ending it is a mark, a line in the record and the close of the session,
-- and the mark goes with the next session, for that is another adventure.

alter table public.campaigns add column ended_at timestamptz;

-- What the game master is shown before ending it: whether it ended already, the creatures that were beaten (the foes with
-- no hit points left on any board of the table) and who would get the experience, with their level.
create function public.campaign_ending(p_campaign uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table ends its adventure' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'ended', (select c.ended_at is not null from public.campaigns c where c.id = p_campaign),
    'beaten', (
      select coalesce(jsonb_agg(t.monster_id order by t.monster_id), '[]'::jsonb)
      from public.tokens t join public.boards b on b.id = t.board_id
      where b.campaign_id = p_campaign and t.side = 'foe' and t.monster_id is not null and t.hp_current <= 0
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

-- Ends the adventure: the experience on every sheet, a line that tells it, the open session closed and the mark, all or
-- nothing. Answers {changed, reason, session}: with one ended already, or a combat running, it changes nothing and says
-- why; `session` is the number of the session it closed, whose summaries wait to be written.
create function public.campaign_end(p_campaign uuid, p_xp int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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

revoke execute on function public.campaign_ending(uuid), public.campaign_end(uuid, int) from public, anon;
grant execute on function public.campaign_ending(uuid), public.campaign_end(uuid, int) to authenticated;

create function public.reopen_campaign()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.campaigns c set ended_at = null where c.id = new.campaign_id and c.ended_at is not null;
  return null;
end;
$$;
revoke execute on function public.reopen_campaign() from public, anon, authenticated;
create trigger game_sessions_reopen_campaign after insert on public.game_sessions
  for each row execute function public.reopen_campaign();

-- As it was, and whether the adventure ended.
drop function public.list_my_campaigns();
create function public.list_my_campaigns()
returns table (
  id uuid,
  title text,
  kind text,
  role text,
  member_count int,
  created_at timestamptz,
  ended boolean
)
language sql
stable
security definer
set search_path = ''
as $$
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

revoke execute on function public.list_my_campaigns() from public, anon;
grant execute on function public.list_my_campaigns() to authenticated;
