-- The spell a character keeps up with its concentration. It has one at most: casting another of them drops the one before,
-- and it ends when damage breaks it, when the character can no longer act, with a long rest or when the game master ends it.
-- Only the server reads it and writes it, as what a character has spent.

create table public.character_concentration (
  character_id uuid primary key references public.characters (id) on delete cascade,
  spell_id text not null check (public.game_event_slug_ok(to_jsonb(spell_id))),
  -- The level it was cast at, which its dice depend on.
  level int not null check (level between 1 and 9)
);
alter table public.character_concentration enable row level security;
revoke all on public.character_concentration from public, anon, authenticated;
grant select, delete on public.character_concentration to service_role;

-- As before, and the sheet may say what spell the character now concentrates on: `concentration` {spell_id, level}.
create or replace function public.character_award(p_campaign uuid, p_request_key uuid, p_sheet jsonb, p_body jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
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
    p_campaign, 'ai_gm', null, null, 'award', 'all', null, p_body, p_request_key
  );
  return 'written';
end;
$$;

-- As before, and nobody keeps a spell up through a long rest.
create or replace function public.rest_long(
  p_campaign uuid, p_request_key uuid, p_day int, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb, p_rested uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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

-- What became of a concentration that damage put to the test: the lines of its saving throw, once under `p_request_key`,
-- and the end of it when the save failed.
create function public.concentration_tested(
  p_campaign uuid, p_request_key uuid, p_character uuid, p_kept boolean, p_events jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
  place int := 0;
begin
  if p_campaign is null or p_request_key is null or p_character is null or p_kept is null then
    raise exception 'a test has a campaign, a key, a character and its result' using errcode = '22023';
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
    delete from public.character_concentration c where c.character_id = p_character;
  end if;
end;
$$;
revoke execute on function public.concentration_tested(uuid, uuid, uuid, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.concentration_tested(uuid, uuid, uuid, boolean, jsonb) to service_role;
