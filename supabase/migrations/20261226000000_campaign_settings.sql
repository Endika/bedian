-- Table settings (E1.1). How a table plays, who runs it, and what it keeps off the scene. Only the
-- gm changes them, through set_campaign_settings.

-- A list of table rules: at most 10 items, each 1 to 120 characters once trimmed, none null.
create function public.is_table_list(p_items text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    cardinality(p_items) <= 10
    and not exists (
      select 1 from unnest(p_items) as item
      where item is null or char_length(btrim(item)) not between 1 and 120
    ),
    false
  );
$$;

alter table public.campaigns
  add column play_mode text not null default 'normal',
  add column gm_mode text not null default 'ia',
  add column lines text[] not null default '{}',
  add column veils text[] not null default '{}',
  add column romance boolean not null default false,
  add constraint campaigns_play_mode_check check (play_mode in ('facil', 'normal', 'heroe')),
  add constraint campaigns_gm_mode_check check (gm_mode in ('ia', 'copiloto', 'humano')),
  add constraint campaigns_lines_check check (public.is_table_list(lines)),
  add constraint campaigns_veils_check check (public.is_table_list(veils));

-- Trims every item and drops empty ones and repeats, keeping the first of each in its place.
create function public.clean_table_list(p_items text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(item order by first_at), '{}')
  from (
    select btrim(raw) as item, min(at) as first_at
    from unnest(p_items) with ordinality as t(raw, at)
    where btrim(raw) <> ''
    group by btrim(raw)
  ) deduped;
$$;

revoke execute on function public.clean_table_list(text[]) from public, anon;

-- Returns the stored settings as one jsonb object:
-- {"play_mode": text, "gm_mode": text, "lines": text[], "veils": text[], "romance": boolean}.
-- The lists are cleaned before the checks run, so eleven items that repeat themselves may fit.
create function public.set_campaign_settings(
  p_campaign uuid,
  p_play_mode text,
  p_gm_mode text,
  p_lines text[],
  p_veils text[],
  p_romance boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored jsonb;
begin
  if p_play_mode is null or p_gm_mode is null or p_lines is null or p_veils is null
    or p_romance is null or not public.is_campaign_gm(p_campaign)
  then
    raise exception 'only the gm of a table changes its settings' using errcode = '42501';
  end if;
  update public.campaigns set
    play_mode = p_play_mode,
    gm_mode = p_gm_mode,
    lines = public.clean_table_list(p_lines),
    veils = public.clean_table_list(p_veils),
    romance = p_romance
  where id = p_campaign
  returning jsonb_build_object(
    'play_mode', play_mode, 'gm_mode', gm_mode, 'lines', lines, 'veils', veils, 'romance', romance
  ) into stored;
  return stored;
end;
$$;

revoke execute on function public.set_campaign_settings(uuid, text, text, text[], text[], boolean)
  from public, anon;
grant execute on function public.set_campaign_settings(uuid, text, text, text[], text[], boolean)
  to authenticated;

-- The return type grows, which create or replace cannot do.
drop function public.export_campaigns();

create function public.export_campaigns()
returns table (
  id uuid,
  title text,
  profile_id text,
  kind text,
  created_at timestamptz,
  role text,
  member_count int,
  owned_by_you boolean,
  play_mode text,
  gm_mode text,
  lines text[],
  veils text[],
  romance boolean
)
language sql
stable
security definer
set search_path = ''
as $$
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
    c.romance
  from public.campaign_members me
  join public.campaigns c on c.id = me.campaign_id
  where me.user_id = (select auth.uid())
  order by c.created_at, c.id;
$$;

revoke execute on function public.export_campaigns() from public, anon;
grant execute on function public.export_campaigns() to authenticated;
