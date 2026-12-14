-- The campaigns of the signed in person, for the list page: the test table first, then the newest.
-- Creating one needs no function: the insert grant and policy already make the person its gm.
create function public.list_my_campaigns()
returns table (
  id uuid,
  title text,
  kind text,
  role text,
  member_count int,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.title,
    c.kind,
    me.role,
    (select count(*)::int from public.campaign_members m where m.campaign_id = c.id),
    c.created_at
  from public.campaign_members me
  join public.campaigns c on c.id = me.campaign_id
  where me.user_id = (select auth.uid())
  order by (c.kind = 'sandbox') desc, c.created_at desc, c.id;
$$;

revoke execute on function public.list_my_campaigns() from public, anon;
grant execute on function public.list_my_campaigns() to authenticated;
