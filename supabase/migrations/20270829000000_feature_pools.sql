-- A feature may spend several of its counter at once, as Lay on Hands does of its pool of hit points, which goes up to 100.
-- `character_use_feature` is the version of 20270826000000 with that change: `uses` is 1 when it is left out.

create or replace function public.character_use_feature(p_character uuid, p_use jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
