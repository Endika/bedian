-- What a game master makes for a character of the table, kept here until its owner takes it: a sheet is only ever
-- written by who owns it. What a game master gives is accepted at that table from the start.

create table public.homebrew_grants (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  item jsonb not null check (jsonb_typeof(item) = 'object' and octet_length(item::text) < 16384),
  created_at timestamptz not null default clock_timestamp()
);

create index homebrew_grants_character_id_idx on public.homebrew_grants (character_id);
create index homebrew_grants_campaign_id_idx on public.homebrew_grants (campaign_id);

alter table public.homebrew_grants enable row level security;
revoke all on public.homebrew_grants from public, anon, authenticated;
grant select on public.homebrew_grants to authenticated;

create policy homebrew_grants_select_owner on public.homebrew_grants
  for select to authenticated
  using (character_id in (select c.id from public.characters c where c.owner_id = (select auth.uid())));

create function public.homebrew_grant(p_campaign uuid, p_character uuid, p_item jsonb, p_content text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- It also refuses who is not the gm, and a character that does not play there.
  perform public.homebrew_rule(p_campaign, p_character, p_item ->> 'id', p_content, 'accepted');
  perform 1 from public.characters where id = p_character for update;
  if (select count(*) from public.homebrew_grants where character_id = p_character) >= 20 then
    raise exception 'the character has too many items to take' using errcode = '54000';
  end if;
  insert into public.homebrew_grants (campaign_id, character_id, item)
  values (p_campaign, p_character, p_item);
end;
$$;

revoke execute on function public.homebrew_grant(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.homebrew_grant(uuid, uuid, jsonb, text) to authenticated;

-- The owner took it, or does not want it. One that is not theirs is left alone.
create function public.homebrew_grant_close(p_grant uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.homebrew_grants g
   using public.characters c
   where g.id = p_grant and c.id = g.character_id and c.owner_id = (select auth.uid());
$$;

revoke execute on function public.homebrew_grant_close(uuid) from public, anon;
grant execute on function public.homebrew_grant_close(uuid) to authenticated;
