-- The game master reads the sheets of the characters cast at its tables and sets what is left of their
-- hit points, which the sheet keeps. A sheet is its owner's, so neither goes through a policy on
-- `characters`: that would show the game master the characters of other people in every list and export
-- the owner makes, as those read the table whole.

create function public.party_character(p_character_id uuid)
returns table (id uuid, profile_id text, schema_version int, data jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.profile_id, c.schema_version, c.data, c.updated_at
    from public.characters c
   where c.id = p_character_id
     and exists (
       select 1
         from public.seat_characters sc
         join public.campaign_seats s on s.id = sc.seat_id
        where sc.character_id = c.id and public.is_campaign_gm(s.campaign_id)
     );
$$;

revoke execute on function public.party_character(uuid) from public, anon;
grant execute on function public.party_character(uuid) to authenticated;

-- Only the server calls this one, after it has checked that the person is the game master of the board
-- the token is on. It answers whether the character was there; one whose sheet has no hit points is left as it is.
create function public.character_set_hit_points(p_character_id uuid, p_current int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed int;
begin
  update public.characters
     set data = jsonb_set(data, '{hitPoints,current}', to_jsonb(greatest(p_current, 0)))
   where id = p_character_id and data #> '{hitPoints,current}' is not null;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke execute on function public.character_set_hit_points(uuid, int) from public, anon, authenticated;
grant execute on function public.character_set_hit_points(uuid, int) to service_role;
