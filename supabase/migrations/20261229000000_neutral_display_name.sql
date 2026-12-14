-- With seats, everyone at a table sees each other's display name. The default used to be the local
-- part of the email, which gives most of the address away, so a new person is now a numbered
-- «Alma errante» until they choose a name, and the profiles that still carry that default change too.

create function public.default_display_name()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'Alma errante ' || (1000 + floor(random() * 9000))::int::text;
$$;

revoke execute on function public.default_display_name() from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name) values (new.id, public.default_display_name());
  return new;
end;
$$;

update public.profiles p
set display_name = public.default_display_name()
from auth.users u
where u.id = p.id
  and p.display_name in (
    btrim(left(split_part(coalesce(u.email, ''), '@', 1), 40)),
    'Sin nombre'
  );
