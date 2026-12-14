-- `encode(..., 'base64')` breaks the text into lines of 76 characters, which the check of `fog.explored`
-- refuses: the memory of a map of more than about 450 cells could not be updated after it was made.
create or replace function public.fog_union(p_stored text, p_seen text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  stored bytea;
  seen bytea := decode(p_seen, 'base64');
begin
  if p_stored is null then
    return p_seen;
  end if;
  stored := decode(p_stored, 'base64');
  if length(stored) <> length(seen) then
    return p_seen;
  end if;
  for i in 0 .. length(seen) - 1 loop
    seen := set_byte(seen, i, get_byte(seen, i) | get_byte(stored, i));
  end loop;
  return replace(encode(seen, 'base64'), E'\n', '');
end;
$$;
