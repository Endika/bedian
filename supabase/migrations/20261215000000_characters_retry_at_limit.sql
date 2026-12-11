-- A retried create of a character that is already stored must reach the unique id, not the limit,
-- so the client can tell it was saved.
create or replace function public.characters_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.characters where id = new.id) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('characters:' || new.owner_id::text, 0));
  if (select count(*) from public.characters where owner_id = new.owner_id) >= 200 then
    raise exception 'character limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;
