-- Whoever keeps a spell up shows it on the board: its token carries `concentrating`, as a barbarian carries its rage. For a
-- character it goes with the spell of its sheet, whichever of the two ends first; any other creature has only the mark.

-- One more than before: a token may carry the conditions of the rules, `concentrating`, and the surrender or the rage.
create or replace function public.token_conditions_valid(p_conditions text[])
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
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
$$;

create function public.concentration_mark()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
revoke execute on function public.concentration_mark() from public, anon, authenticated;
create trigger character_concentration_mark
  after insert or update or delete on public.character_concentration
  for each row execute function public.concentration_mark();

create function public.concentration_unmarked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.character_concentration c where c.character_id = new.character_id;
  return null;
end;
$$;
revoke execute on function public.concentration_unmarked() from public, anon, authenticated;
create trigger tokens_concentration_unmarked
  after update of conditions on public.tokens
  for each row
  when (
    new.character_id is not null
    and 'concentrating' = any (old.conditions) and not 'concentrating' = any (new.conditions)
  )
  execute function public.concentration_unmarked();

update public.tokens t set conditions = t.conditions || 'concentrating'::text
where t.character_id in (select c.character_id from public.character_concentration c)
  and not 'concentrating' = any (t.conditions);

-- A creature lets go of its spell. The token of a character may have lost the mark before.
create function public.concentration_drop(p_token uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.character_concentration c
  where c.character_id = (select t.character_id from public.tokens t where t.id = p_token);
  update public.tokens t set conditions = array_remove(t.conditions, 'concentrating')
  where t.id = p_token and 'concentrating' = any (t.conditions);
$$;
revoke execute on function public.concentration_drop(uuid) from public, anon, authenticated;
grant execute on function public.concentration_drop(uuid) to service_role;

-- As `concentration_tested`, for any creature of the board. The earlier one stays while the server that calls it runs.
create function public.concentration_saved(
  p_campaign uuid, p_request_key uuid, p_token uuid, p_kept boolean, p_events jsonb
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
revoke execute on function public.concentration_saved(uuid, uuid, uuid, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.concentration_saved(uuid, uuid, uuid, boolean, jsonb) to service_role;
