-- What the AI game master remembers of the session that is being played. It reads only the newest lines of the record, so
-- in a long evening what was said at the start was forgotten, and even denied. As the record grows the server condenses
-- the lines into notes, on top of the notes before, and the game master reads them with the summaries of the other sessions.
--
-- The notes hold what only the game master knows, so nobody reads them from the browser: the table has no grant and no
-- policy, like the secrets of a board. They live apart from `game_sessions` so that writing them notifies nobody.

create table public.session_notes (
  session_id uuid primary key references public.game_sessions (id) on delete cascade,
  -- The last line of the record that the notes tell of.
  up_to bigint not null,
  text text not null default '' check (pg_catalog.char_length(text) <= 8000),
  lease_id uuid,
  lease_until timestamptz,
  check ((lease_id is null) = (lease_until is null))
);
alter table public.session_notes enable row level security;
revoke all on public.session_notes from public, anon, authenticated;
grant select on public.session_notes to service_role;

-- Takes the work of the notes of the open session when at least `p_min_chars` were said since the last ones, for
-- `p_lease_seconds`: a work that fails is left for its lease to run out, and tried again then. Answers null when there
-- is nothing to do, or the lease, the notes so far and the stretch of lines to add, which stops at `p_max_chars`.
create function public.claim_session_notes(
  p_campaign uuid, p_min_chars int, p_max_chars int, p_lease_seconds int
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_ public.game_sessions;
  held public.session_notes;
  lease uuid := gen_random_uuid();
  said bigint;
  last_seq bigint;
begin
  select * into open_ from public.game_sessions s where s.campaign_id = p_campaign and s.ended_at is null;
  if not found then
    return null;
  end if;
  insert into public.session_notes (session_id, up_to) values (open_.id, open_.from_seq - 1)
  on conflict (session_id) do nothing;
  select * into held from public.session_notes n where n.session_id = open_.id for update;
  if held.lease_until > now() then
    return null;
  end if;
  -- A line with no text, such as a roll, is told in about 60 characters.
  select max(l.total), max(l.seq) filter (where l.total <= p_max_chars or l.place = 1) into said, last_seq
  from (
    select e.seq, row_number() over (order by e.seq) as place,
      sum(coalesce(pg_catalog.char_length(e.body ->> 'text'), 60)) over (order by e.seq) as total
    from public.game_events e where e.campaign_id = p_campaign and e.seq > held.up_to
  ) l;
  if said is null or said < p_min_chars then
    return null;
  end if;
  update public.session_notes n set
    lease_id = lease, lease_until = now() + make_interval(secs => p_lease_seconds)
  where n.session_id = open_.id;
  return jsonb_build_object(
    'lease_id', lease, 'session_id', open_.id, 'text', held.text, 'from_seq', held.up_to + 1, 'to_seq', last_seq
  );
end;
$$;

-- Stores the notes, which now tell of the record up to `p_up_to`, if the lease is still the one held. Answers whether it was.
create function public.finish_session_notes(p_session uuid, p_lease uuid, p_text text, p_up_to bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.session_notes n set
    text = p_text, up_to = p_up_to, lease_id = null, lease_until = null
  where n.session_id = p_session and n.lease_id = p_lease;
  return found;
end;
$$;

revoke execute on function public.claim_session_notes(uuid, int, int, int),
  public.finish_session_notes(uuid, uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.claim_session_notes(uuid, int, int, int),
  public.finish_session_notes(uuid, uuid, text, bigint) to service_role;
