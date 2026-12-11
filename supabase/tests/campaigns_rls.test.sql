begin;
select plan(94);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bran''s keep', 'srd-5.2', 'campaign');

create function public.tmp_title_update_count(target uuid) returns int
language plpgsql as $$
declare changed int;
begin
  update public.campaigns set title = 'hacked' where id = target;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
grant execute on function public.tmp_title_update_count(uuid) to authenticated;

select is(
  (select role from public.campaign_members
    where campaign_id = 'b0000000-0000-0000-0000-000000000001'
      and user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  'gm',
  'creating a campaign makes its owner the gm'
);

select throws_ok(
  $$ insert into public.campaigns (owner_id, title, profile_id, kind)
     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Two', 'srd-5.2', 'sandbox'),
            ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Again', 'srd-5.2', 'sandbox') $$,
  '23505',
  null,
  'a person cannot have two sandboxes'
);
select throws_ok(
  $$ insert into public.campaigns (owner_id, title, profile_id, kind)
     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'x', 'srd-5.2', 'other') $$,
  '23514',
  null,
  'the kind must be sandbox or campaign'
);
select is(
  (select proconfig from pg_proc where oid = 'public.is_campaign_member(uuid)'::regprocedure),
  array['search_path=""'],
  'is_campaign_member pins an empty search path'
);
select is(
  (select proconfig from pg_proc where oid = 'public.is_campaign_gm(uuid)'::regprocedure),
  array['search_path=""'],
  'is_campaign_gm pins an empty search path'
);
select is(
  (select array[prosecdef::text, provolatile::text] from pg_proc where oid = 'public.is_campaign_member(uuid)'::regprocedure),
  array['true', 's'],
  'is_campaign_member is security definer and stable'
);
select is(
  (select array[prosecdef::text, provolatile::text] from pg_proc where oid = 'public.is_campaign_gm(uuid)'::regprocedure),
  array['true', 's'],
  'is_campaign_gm is security definer and stable'
);
select is(
  (select proconfig from pg_proc where oid = 'public.my_campaign_ids()'::regprocedure),
  array['search_path=""'],
  'my_campaign_ids pins an empty search path'
);
select is(
  (select array[prosecdef::text, provolatile::text] from pg_proc where oid = 'public.my_campaign_ids()'::regprocedure),
  array['true', 's'],
  'my_campaign_ids is security definer and stable'
);
select matches(
  (select prosrc from pg_proc where oid = 'public.campaigns_limit()'::regprocedure),
  'pg_advisory_xact_lock',
  'the limit trigger serialises the inserts of one owner'
);
select matches(
  (select prosrc from pg_proc where oid = 'public.ensure_sandbox(text)'::regprocedure),
  'pg_advisory_xact_lock',
  'ensure_sandbox serialises the calls of one person'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is(
  (select title || '|' || kind || '|' || profile_id || '|' || owner_id::text
     from public.ensure_sandbox('srd-5.2')),
  'Mesa de pruebas|sandbox|srd-5.2|aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'A gets a sandbox called Mesa de pruebas, owned by A'
);
select is(
  (select count(*)::int from public.campaigns where kind = 'sandbox'),
  1,
  'there is one sandbox'
);
select is(
  (select role from public.campaign_members where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'gm',
  'A is the gm of the sandbox'
);
select is(
  (select id from public.ensure_sandbox('srd-5.2')),
  (select id from public.campaigns where kind = 'sandbox'),
  'asking again returns the same sandbox'
);
select is(
  (select id from public.ensure_sandbox('other-profile')),
  (select id from public.campaigns where kind = 'sandbox'),
  'asking again with another profile still returns the first sandbox'
);
select is(
  (select count(*)::int from public.campaigns where kind = 'sandbox'),
  1,
  'still one sandbox after asking twice'
);
select is(
  (select count(*)::int from public.campaign_members),
  1,
  'still one membership after asking twice'
);

select throws_ok(
  $$ insert into public.campaigns (title, profile_id, kind) values ('Mine', 'srd-5.2', 'sandbox') $$,
  '42501',
  null,
  'A cannot create a sandbox by hand'
);
select lives_ok(
  $$ insert into public.campaigns (id, title, profile_id, kind)
     values ('a0000000-0000-0000-0000-000000000001', 'The Lost Mine', 'srd-5.2', 'campaign') $$,
  'A creates a campaign'
);
select is(
  (select owner_id from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'the owner is the signed in user'
);
select is(
  (select role from public.campaign_members
    where campaign_id = 'a0000000-0000-0000-0000-000000000001'
      and user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'gm',
  'the creator is the gm of the new campaign'
);
select throws_ok(
  $$ insert into public.campaigns (owner_id, title, profile_id, kind)
     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Stolen', 'srd-5.2', 'campaign') $$,
  '42501',
  null,
  'A cannot create a campaign for B'
);
select throws_ok(
  $$ insert into public.campaigns (title, profile_id, kind, created_at)
     values ('Old', 'srd-5.2', 'campaign', '2000-01-01') $$,
  '42501',
  null,
  'the creation time cannot be set by the client'
);
select throws_ok(
  $$ delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'a campaign cannot be deleted by the client'
);

select is(
  (select count(*)::int from public.campaigns),
  2,
  'A sees only their own campaigns'
);
select is(
  (select count(*)::int from public.campaigns where id = 'b0000000-0000-0000-0000-000000000001'),
  0,
  'A cannot read the campaign of B'
);
select is(
  (select count(*)::int from public.campaign_members where campaign_id = 'b0000000-0000-0000-0000-000000000001'),
  0,
  'A cannot read the members of B'
);
select is(
  (select count(*)::int from public.campaign_members),
  2,
  'A sees only memberships of their own campaigns'
);

select is(
  public.tmp_title_update_count('b0000000-0000-0000-0000-000000000001'),
  0,
  'A changes the title of 0 campaigns of B'
);
select throws_ok(
  $$ delete from public.campaign_members where campaign_id = 'b0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'A cannot remove members of B'
);
select throws_ok(
  $$ insert into public.campaign_members (campaign_id, user_id, role)
     values ('b0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'player') $$,
  '42501',
  null,
  'A cannot join the campaign of B'
);
select throws_ok(
  $$ insert into public.campaign_members (campaign_id, user_id, role)
     values ('b0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm') $$,
  '42501',
  null,
  'A cannot make themselves gm of the campaign of B'
);

select lives_ok(
  $$ update public.campaigns set title = 'The Found Mine' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'A changes the title of their own campaign'
);
select is(
  (select title from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'The Found Mine',
  'the new title is stored'
);
select throws_ok(
  $$ update public.campaigns set owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'A cannot hand a campaign to B'
);
select throws_ok(
  $$ update public.campaigns set kind = 'sandbox' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the kind of a campaign cannot change'
);
select throws_ok(
  $$ update public.campaigns set profile_id = 'other' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the profile of a campaign cannot change'
);
select throws_ok(
  $$ update public.campaigns set created_at = '2000-01-01' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the creation time cannot change'
);
select throws_ok(
  $$ update public.campaigns set title = '' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'an empty title is rejected'
);
select throws_ok(
  $$ update public.campaigns set title = ' padded ' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'a title with spaces around it is rejected'
);
select throws_ok(
  $$ update public.campaigns set title = repeat('t', 81) where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'a title of 81 characters is rejected'
);
select lives_ok(
  $$ update public.campaigns set title = repeat('t', 80) where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'a title of 80 characters is accepted'
);
select throws_ok(
  $$ insert into public.campaigns (title, profile_id, kind) values ('x', 'SRD 5.2', 'campaign') $$,
  '23514',
  null,
  'a profile id with capitals or spaces is rejected'
);
select is(public.is_campaign_member('a0000000-0000-0000-0000-000000000001'), true, 'A is a member of their campaign');
select is(public.is_campaign_gm('a0000000-0000-0000-0000-000000000001'), true, 'A is gm of their campaign');
select is(public.is_campaign_member('b0000000-0000-0000-0000-000000000001'), false, 'A is not a member of the campaign of B');
select is(public.is_campaign_gm('b0000000-0000-0000-0000-000000000001'), false, 'A is not gm of the campaign of B');
select is(public.is_campaign_member('99999999-9999-9999-9999-999999999999'), false, 'nobody is a member of a campaign that does not exist');

-- Membership comes only from the trigger: clients cannot manage members at all.
select throws_ok(
  $$ insert into public.campaign_members (campaign_id, user_id, role)
     values ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player') $$,
  '42501',
  null,
  'the owner cannot add a player'
);
select throws_ok(
  $$ update public.campaign_members set role = 'player'
     where campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the owner cannot update memberships'
);
select throws_ok(
  $$ update public.campaign_members set role = 'gm' where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '42501',
  null,
  'nobody can promote themselves to gm'
);
select throws_ok(
  $$ delete from public.campaign_members where campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the owner cannot delete memberships'
);
select is(
  (select array_agg(c order by c) from public.my_campaign_ids() c),
  (select array_agg(id order by id) from public.campaigns),
  'my_campaign_ids returns the campaigns A belongs to and nothing else'
);

-- B is made a player of A's campaign by an administrator, as an invitation flow of E will.
reset role;
insert into public.campaign_members (campaign_id, user_id, role)
  values ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  (select count(*)::int from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  1,
  'a player reads the campaign'
);
select is(
  (select count(*)::int from public.campaign_members where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  2,
  'a player reads the list of members'
);
select is(
  (select count(*)::int from public.campaigns where kind = 'sandbox'),
  0,
  'a player does not see the sandbox of the owner'
);
select is(
  (select array_agg(c order by c) from public.my_campaign_ids() c),
  array['a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001']::uuid[],
  'my_campaign_ids returns the own campaign and the one B plays in, not the sandbox of A'
);
select is(public.is_campaign_member('a0000000-0000-0000-0000-000000000001'), true, 'a player is a member');
select is(public.is_campaign_gm('a0000000-0000-0000-0000-000000000001'), false, 'a player is not gm');
select is(
  public.tmp_title_update_count('a0000000-0000-0000-0000-000000000001'),
  0,
  'a player changes the title of 0 campaigns'
);
select throws_ok(
  $$ update public.campaign_members set role = 'gm' where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  '42501',
  null,
  'a player cannot promote themselves to gm'
);
select throws_ok(
  $$ delete from public.campaign_members where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  '42501',
  null,
  'a player cannot leave or remove anyone'
);
select throws_ok(
  $$ insert into public.campaign_members (campaign_id, user_id, role)
     values ('a0000000-0000-0000-0000-000000000001', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'player') $$,
  '42501',
  null,
  'a player cannot add members'
);
select is(
  (select count(*)::int from public.export_campaigns()),
  2,
  'the export lists the campaigns B belongs to and no others'
);
select is(
  (select role || ':' || member_count || ':' || owned_by_you from public.export_campaigns() where title = 'Bran''s keep'),
  'gm:1:true',
  'the export gives the own role, the member count and the ownership of an owned campaign'
);
select is(
  (select role || ':' || member_count || ':' || owned_by_you from public.export_campaigns() where title = repeat('t', 80)),
  'player:2:false',
  'the export gives the same for a campaign where B only plays'
);

reset role;
select is(
  (select role from public.campaign_members
    where campaign_id = 'a0000000-0000-0000-0000-000000000001'
      and user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  'player',
  'the player is still a player'
);
select is(
  (select title from public.campaigns where id = 'b0000000-0000-0000-0000-000000000001'),
  'Bran''s keep',
  'the campaign of B was not changed by A'
);

-- The cap of 20 campaigns per person, the sandbox included.
insert into public.campaigns (owner_id, title, profile_id, kind)
  select 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'c' || n, 'srd-5.2', 'campaign' from generate_series(1, 19) n;
insert into public.campaigns (owner_id, title, profile_id, kind)
  select 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'd' || n, 'srd-5.2', 'campaign' from generate_series(1, 20) n;

set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select lives_ok(
  $$ select public.ensure_sandbox('srd-5.2') $$,
  'C gets the 20th campaign, the sandbox'
);
select lives_ok(
  $$ select public.ensure_sandbox('srd-5.2') $$,
  'asking for the sandbox at the cap still works'
);
select throws_ok(
  $$ insert into public.campaigns (title, profile_id, kind) values ('21st', 'srd-5.2', 'campaign') $$,
  '54000',
  null,
  'C cannot create the 21st campaign'
);
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select public.ensure_sandbox('srd-5.2') $$,
  '54000',
  null,
  'D at the cap cannot get a sandbox'
);
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select lives_ok(
  $$ insert into public.campaigns (title, profile_id, kind) values ('Free', 'srd-5.2', 'campaign') $$,
  'the cap of C and D does not count against B'
);
select throws_ok(
  $$ select public.ensure_sandbox('SRD 5.2') $$,
  '23514',
  null,
  'a sandbox needs a valid profile id'
);

set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok(
  $$ select public.ensure_sandbox('srd-5.2') $$,
  '42501',
  null,
  'ensure_sandbox needs a signed in person'
);

set local role anon;
reset request.jwt.claims;
select throws_ok($$ select count(*) from public.campaigns $$, '42501', null, 'anon cannot read campaigns');
select throws_ok($$ select count(*) from public.campaign_members $$, '42501', null, 'anon cannot read members');
select throws_ok(
  $$ insert into public.campaigns (title, profile_id, kind) values ('x', 'srd-5.2', 'campaign') $$,
  '42501',
  null,
  'anon cannot create campaigns'
);
select throws_ok($$ update public.campaigns set title = 'x' $$, '42501', null, 'anon cannot update campaigns');
select throws_ok($$ delete from public.campaign_members $$, '42501', null, 'anon cannot remove members');
select throws_ok($$ select public.ensure_sandbox('srd-5.2') $$, '42501', null, 'anon cannot call ensure_sandbox');
select throws_ok(
  $$ select public.is_campaign_member('a0000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'anon cannot call is_campaign_member'
);
select throws_ok(
  $$ select public.is_campaign_gm('a0000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'anon cannot call is_campaign_gm'
);
select throws_ok($$ select public.my_campaign_ids() $$, '42501', null, 'anon cannot call my_campaign_ids');
select throws_ok($$ select * from public.export_campaigns() $$, '42501', null, 'anon cannot call export_campaigns');
select throws_ok($$ insert into public.campaign_members (campaign_id, user_id, role)
  values ('a0000000-0000-0000-0000-000000000001', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'player') $$, '42501', null, 'anon cannot add members');
select throws_ok($$ update public.campaign_members set role = 'gm' $$, '42501', null, 'anon cannot update members');

reset role;
select throws_ok(
  $$ insert into public.campaigns (owner_id, title, profile_id, kind)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Second', 'srd-5.2', 'sandbox') $$,
  '23505',
  null,
  'the table itself refuses a second sandbox'
);

delete from auth.users where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
select is(
  (select count(*)::int from public.campaigns where owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  0,
  'deleting the account deletes its campaigns'
);
select is(
  (select count(*)::int from public.campaign_members where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  0,
  'deleting the account deletes its memberships, those of other campaigns too'
);
select is(
  (select count(*)::int from public.campaign_members where campaign_id = 'b0000000-0000-0000-0000-000000000001'),
  0,
  'deleting the account deletes the members of its campaigns'
);
select is(
  (select count(*)::int from public.campaigns where owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  2,
  'the campaigns of A remain'
);
select is(
  (select count(*)::int from public.campaign_members where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  1,
  'A stays the only member left in their campaign'
);

select * from finish();
rollback;
