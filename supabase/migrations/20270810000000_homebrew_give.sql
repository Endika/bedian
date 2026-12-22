-- The AI game master gives items too, and it has no session of its own: what giving is goes into a function for the
-- server, and the one of a person only adds who may.

create function public.homebrew_give(
  p_campaign uuid, p_character uuid, p_grant uuid, p_item jsonb, p_content text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

revoke execute on function public.homebrew_give(uuid, uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.homebrew_give(uuid, uuid, uuid, jsonb, text) to service_role;

create or replace function public.homebrew_grant(p_campaign uuid, p_character uuid, p_item jsonb, p_content text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_campaign is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a campaign gives items there' using errcode = '42501';
  end if;
  perform public.homebrew_give(p_campaign, p_character, gen_random_uuid(), p_item, p_content);
end;
$$;
