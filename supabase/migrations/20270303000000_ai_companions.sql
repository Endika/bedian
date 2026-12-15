-- AI companions (E7.1). The game master of a table gives it a companion the AI invented: the
-- character is the game master's own (their list, their export, their account deletion) and sits in
-- a free AI seat of the table, or in a new one. The personality lives in the character's data.

create function public.add_ai_companion(
  p_campaign uuid,
  p_character uuid,
  p_schema_version int,
  p_data jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  profile text;
  seat uuid;
begin
  if uid is null or p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table adds companions' using errcode = '42501';
  end if;
  -- The sheet this version of the function knows how to store is schema 1; a newer schema comes
  -- with its own migration of this function, and an older one is migrated by the client first.
  if p_character is null or p_schema_version is distinct from 1
    or jsonb_typeof(p_data) is distinct from 'object'
    or jsonb_typeof(p_data -> 'name') is distinct from 'string'
  then
    raise exception 'not a character' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || p_campaign::text, 0));
  if (
    select count(*) from public.campaign_seats
    where campaign_id = p_campaign and controller = 'ai' and character_id is not null
  ) >= 3 then
    raise exception 'a table has at most three AI companions' using errcode = '54000';
  end if;
  select c.profile_id into profile from public.campaigns c where c.id = p_campaign;
  select s.id into seat from public.campaign_seats s
  where s.campaign_id = p_campaign and s.controller = 'ai' and s.character_id is null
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
  update public.campaign_seats set character_id = p_character where id = seat;
  return seat;
end;
$$;

revoke execute on function public.add_ai_companion(uuid, uuid, int, jsonb) from public, anon;
grant execute on function public.add_ai_companion(uuid, uuid, int, jsonb) to authenticated;
