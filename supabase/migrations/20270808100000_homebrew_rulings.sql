-- What each game master decided about the homebrew items that the characters of the table bring. An item that the
-- rules do not allow, or that was made for this very campaign, acts as the plain item it is made from until the game
-- master accepts it. `content` is the text of what was accepted, without how many uses are left: an item that changes
-- afterwards is asked about again.

create table public.homebrew_rulings (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 60),
  content text not null check (char_length(content) between 1 and 8000),
  verdict text not null check (verdict in ('accepted', 'plain')),
  decided_at timestamptz not null default now(),
  primary key (campaign_id, character_id, item_id)
);

create index homebrew_rulings_character_id_idx on public.homebrew_rulings (character_id);

alter table public.homebrew_rulings enable row level security;
revoke all on public.homebrew_rulings from public, anon, authenticated;
grant select on public.homebrew_rulings to authenticated;

create policy homebrew_rulings_select_member on public.homebrew_rulings
  for select to authenticated
  using (campaign_id in (select public.my_campaign_ids()));

create function public.homebrew_rule(
  p_campaign uuid, p_character uuid, p_item text, p_content text, p_verdict text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

revoke execute on function public.homebrew_rule(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.homebrew_rule(uuid, uuid, text, text, text) to authenticated;
