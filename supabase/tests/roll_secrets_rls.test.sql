begin;
select plan(121);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- Alice owns the table and is its gm; Bob is a second gm; Dan plays; Carol is outside; Erin has her own table.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'gm'),
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

-- Stores a sealed roll whose commitment is the real one for its secret, as the function does.
create function public.tmp_hidden(
  p_id uuid, p_actor uuid, p_visibility text, p_total int default 14, p_salt text default repeat('b', 64),
  p_text text default null, p_secret_total int default null, p_secret_success boolean default null
)
returns void language sql as $$
  select public.insert_hidden_roll(
    jsonb_build_object(
      'id', p_id, 'campaign_id', 'a0000000-0000-0000-0000-000000000001', 'actor_id', p_actor,
      'spec', '1d20', 'purpose', '', 'outcome', null, 'total', null, 'success', null,
      'anim_seed', 5, 'visibility', p_visibility,
      'commitment', public.roll_commitment(
        p_id, '1d20', coalesce(p_text, '{"dice":[],"total":' || p_total || ',"success":null,"hit":null}'), p_salt
      ),
      'salt', null, 'source', 'server', 'request_key', gen_random_uuid()
    ),
    jsonb_build_object(
      'outcome', jsonb_build_object('dice', jsonb_build_array(), 'total', p_total, 'success', null, 'hit', null),
      'outcome_text', coalesce(p_text, '{"dice":[],"total":' || p_total || ',"success":null,"hit":null}'),
      'total', coalesce(p_secret_total, p_total), 'success', p_secret_success, 'salt', p_salt
    )
  );
$$;

-- Structure.
select has_table('public', 'roll_secrets', 'the secrets have their own table');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.roll_secrets'::regclass),
  'row level security is on'
);
select is(
  (select count(*)::int from pg_policies where tablename = 'roll_secrets'),
  1,
  'the only policy is the read one'
);
select is(
  (select array_agg(privilege_type::text order by privilege_type)
     from information_schema.role_table_grants
    where table_name = 'roll_secrets' and table_schema = 'public' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated can only select'
);
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_name = 'roll_secrets' and table_schema = 'public' and grantee in ('anon', 'public')),
  0,
  'anon and public have no grants'
);
select ok(
  not has_function_privilege('authenticated', 'public.insert_hidden_roll(jsonb, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.insert_hidden_roll(jsonb, jsonb)', 'execute'),
  'no client can insert a hidden roll'
);
select ok(
  not has_function_privilege('authenticated', 'public.reveal_roll(uuid, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.reveal_roll(uuid, uuid)', 'execute'),
  'no client can reveal a roll'
);
select ok(
  has_function_privilege('service_role', 'public.reveal_roll(uuid, uuid)', 'execute')
    and has_function_privilege('service_role', 'public.insert_hidden_roll(jsonb, jsonb)', 'execute'),
  'the service role can do both'
);
select ok(
  not has_function_privilege('anon', 'public.export_roll_secrets()', 'execute'),
  'anon cannot export secrets'
);

-- Writing, as the function does.
set local role service_role;

select lives_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm') $$,
  'a gm stores a gm roll'
);
select lives_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000002', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'self') $$,
  'a player stores a self roll'
);
select lives_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'self') $$,
  'a gm stores a self roll'
);
select throws_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000004', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'gm') $$,
  '42501',
  null,
  'a player cannot roll for the gm, not even through the service role'
);
select throws_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000005', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'self') $$,
  '42501',
  null,
  'someone outside the campaign cannot roll'
);
select is(
  (select count(*)::int from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000004'),
  0,
  'a refused hidden roll leaves no secret behind'
);
select throws_ok(
  $$ insert into public.roll_secrets (roll_id, outcome, outcome_text, total, success, salt)
     select roll_id, outcome, outcome_text, total, success, salt from public.roll_secrets
      where roll_id = '11111111-0000-4000-8000-000000000001' $$,
  '23505',
  null,
  'a roll has one secret'
);
select lives_ok(
  $$ insert into public.rolls (id, campaign_id, actor_id, spec, outcome, total, anim_seed, request_key)
     values ('22222222-0000-4000-8000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 7, 1, gen_random_uuid()) $$,
  'a public roll is stored as before'
);
select throws_ok(
  $$ insert into public.roll_secrets (roll_id, outcome, outcome_text, total, salt)
     values ('22222222-0000-4000-8000-000000000001', '{"total":7}', '{"total":7}', 7, repeat('c', 64)) $$,
  '42501',
  null,
  'a public roll cannot have a secret'
);

-- The shape of a row.
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, visibility)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', null, null, 1, gen_random_uuid(), 'gm') $$,
  '23514',
  null,
  'a hidden roll needs its commitment'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, commitment)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 7, 1, gen_random_uuid(), repeat('a', 64)) $$,
  '23514',
  null,
  'a public roll has no commitment'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', null, null, 1, gen_random_uuid()) $$,
  '23514',
  null,
  'a public roll has its result'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, visibility, commitment)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 7, 1, gen_random_uuid(), 'gm', repeat('a', 64)) $$,
  '23514',
  null,
  'a hidden roll is born sealed: a result without salt is refused'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, visibility, commitment, salt)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', null, null, 1, gen_random_uuid(), 'gm', repeat('a', 64), repeat('b', 64)) $$,
  '23514',
  null,
  'a salt without a result is refused'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, visibility, commitment)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', null, null, 1, gen_random_uuid(), 'gm', 'xyz') $$,
  '23514',
  null,
  'a commitment is 64 hex characters'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, success, anim_seed, request_key, visibility, commitment)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', null, null, true, 1, gen_random_uuid(), 'gm', repeat('a', 64)) $$,
  '23514',
  null,
  'a sealed roll does not carry a verdict'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, visibility, commitment, salt)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 7, 1, gen_random_uuid(), 'gm', repeat('a', 64), 'short') $$,
  '23514',
  null,
  'a salt is 64 hex characters'
);
select throws_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000041', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 14, 'short') $$,
  '23514',
  null,
  'the stored salt is 64 hex characters too'
);

reset role;

select is(
  (select count(*)::int from public.roll_secrets),
  3,
  'three secrets in all'
);
select is(
  (select outcome is null and total is null and success is null and salt is null from public.rolls where id = '11111111-0000-4000-8000-000000000001'),
  true,
  'the public row of a hidden roll has no result and no salt'
);
select throws_ok(
  $$ update public.roll_secrets set total = 20 where roll_id = '11111111-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'a secret cannot be rewritten, not even by its owner role'
);

-- Reading.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(
  (select array_agg(roll_id::text order by roll_id) from public.roll_secrets),
  array['11111111-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003'],
  'a gm reads the gm roll and her own self roll, not a player''s self roll'
);
select throws_ok(
  $$ insert into public.roll_secrets (roll_id, outcome, outcome_text, total, salt)
     values ('11111111-0000-4000-8000-000000000001', '{}', '{}', 20, repeat('c', 64)) $$,
  '42501',
  null,
  'a client cannot write a secret'
);
select throws_ok(
  $$ update public.roll_secrets set total = 20 $$,
  '42501',
  null,
  'a client cannot update a secret'
);
select throws_ok(
  $$ delete from public.roll_secrets $$,
  '42501',
  null,
  'a client cannot delete a secret'
);
select is(
  (select count(*)::int from public.rolls where outcome is null and commitment is not null),
  3,
  'the member reads the sealed rows of the table'
);
select is(
  (select count(*)::int from jsonb_array_elements(public.export_roll_secrets())),
  2,
  'the export holds the secrets of the rolls she made'
);

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  (select array_agg(roll_id::text) from public.roll_secrets),
  array['11111111-0000-4000-8000-000000000001'],
  'a second gm reads the gm roll and nothing else'
);
select is(
  (select count(*)::int from jsonb_array_elements(public.export_roll_secrets())),
  0,
  'and exports none: the gm roll is not hers'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select array_agg(roll_id::text) from public.roll_secrets),
  array['11111111-0000-4000-8000-000000000002'],
  'a player reads only her own self roll'
);
select is(
  (select count(*)::int from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000001'),
  0,
  'a player cannot read the gm roll'
);
select is(
  (select count(*)::int from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000003'),
  0,
  'a player cannot read the gm''s self roll'
);
select is(
  (select count(*)::int from jsonb_array_elements(public.export_roll_secrets())),
  1,
  'a player exports her own secret'
);
select is(
  (select public.export_roll_secrets() -> 0 ->> 'roll_id'),
  '11111111-0000-4000-8000-000000000002',
  'and it is hers'
);

set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.roll_secrets), 0, 'someone outside the campaign reads no secrets');
select is(public.export_roll_secrets(), '[]'::jsonb, 'and exports none');

set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is((select count(*)::int from public.roll_secrets), 0, 'the gm of another campaign reads no secrets');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select count(*) from public.roll_secrets $$, '42501', null, 'anonymous cannot read secrets');
select throws_ok($$ select public.export_roll_secrets() $$, '42501', null, 'anonymous cannot export them');

reset role;

-- Revealing, as the function does.
set local role service_role;
select lives_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000011', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 17) $$,
  'a gm roll to reveal'
);
select throws_ok(
  $$ select public.reveal_roll('11111111-0000-4000-8000-000000000011', 'dddddddd-dddd-dddd-dddd-dddddddddddd') $$,
  '42501',
  'this roll cannot be revealed',
  'a player cannot reveal'
);
select throws_ok(
  $$ select public.reveal_roll('11111111-0000-4000-8000-000000000011', 'cccccccc-cccc-cccc-cccc-cccccccccccc') $$,
  '42501',
  'this roll cannot be revealed',
  'someone outside cannot reveal'
);
select throws_ok(
  $$ select public.reveal_roll('11111111-0000-4000-8000-000000000011', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee') $$,
  '42501',
  'this roll cannot be revealed',
  'the gm of another campaign cannot reveal'
);
select throws_ok(
  $$ select public.reveal_roll('11111111-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501',
  'this roll cannot be revealed',
  'a self roll cannot be revealed, not even by a gm'
);
select throws_ok(
  $$ select public.reveal_roll('11111111-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501',
  'this roll cannot be revealed',
  'nor by its own actor'
);
select throws_ok(
  $$ select public.reveal_roll('22222222-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501',
  'this roll cannot be revealed',
  'a public roll has nothing to reveal'
);
select throws_ok(
  $$ select public.reveal_roll('99999999-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501',
  'this roll cannot be revealed',
  'a roll that does not exist cannot be revealed'
);
select is(
  (select outcome is null and salt is null from public.rolls where id = '11111111-0000-4000-8000-000000000011'),
  true,
  'the refused attempts changed nothing'
);
select is(
  (select (public.reveal_roll('11111111-0000-4000-8000-000000000011', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')).total),
  17,
  'a gm reveals: the result comes back'
);
select is(
  (select array[total::text, salt, (outcome ->> 'total')] from public.rolls where id = '11111111-0000-4000-8000-000000000011'),
  array['17', repeat('b', 64), '17'],
  'the public row now holds the result and the salt of the secret'
);
select is(
  (select commitment from public.rolls where id = '11111111-0000-4000-8000-000000000011'),
  public.roll_commitment('11111111-0000-4000-8000-000000000011', '1d20', '{"dice":[],"total":17,"success":null,"hit":null}', repeat('b', 64)),
  'and the commitment is the one it was'
);
reset role;
create temp table revealed_once as
  select to_jsonb(r) as row_data from public.rolls r where id = '11111111-0000-4000-8000-000000000011';
set local role service_role;
select lives_ok(
  $$ select public.reveal_roll('11111111-0000-4000-8000-000000000011', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  'revealing again is allowed'
);
reset role;
select is(
  (select to_jsonb(r) from public.rolls r where id = '11111111-0000-4000-8000-000000000011'),
  (select row_data from revealed_once),
  'and it changes nothing'
);

-- The whitelist of the trigger, with a role that may update the table.
select lives_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000021', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 12) $$,
  'a gm roll for the whitelist'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":20,"success":null,"hit":null}', total = 20, salt = repeat('b', 64)
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'a sealed roll cannot be revealed with another result than its secret'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, salt = repeat('c', 64)
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'nor with another salt'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[{"term":0,"sides":20,"value":12,"discarded":false}],"total":12,"success":null,"hit":null}', total = 12, salt = repeat('b', 64)
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'nor with another outcome, even with the right total'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, success = true, salt = repeat('b', 64)
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'nor with another verdict'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 13, salt = repeat('b', 64)
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'nor with another total, even with the right outcome'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, salt = repeat('b', 64), purpose = 'changed'
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'the reveal cannot move any other column with it: purpose'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, salt = repeat('b', 64), commitment = repeat('d', 64)
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'the reveal cannot move any other column with it: commitment'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, salt = repeat('b', 64), anim_seed = 9
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'the reveal cannot move any other column with it: animation seed'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, salt = repeat('b', 64), spec = '1d4'
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'the reveal cannot move any other column with it: notation'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, salt = repeat('b', 64), visibility = 'self'
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'the reveal cannot move any other column with it: visibility'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, salt = repeat('b', 64), actor_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'the reveal cannot move any other column with it: actor'
);
select throws_ok(
  $$ update public.rolls set purpose = 'changed' where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'a sealed roll cannot change without being revealed'
);
select throws_ok(
  $$ update public.rolls set total = total where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'not even a sealed roll can be written as it is'
);
select throws_ok(
  $$ update public.rolls set salt = repeat('b', 64) where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'a salt alone is not a reveal'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'a result without the salt is not a reveal'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":14,"success":null,"hit":null}', total = 14, salt = repeat('b', 64)
      where id = '11111111-0000-4000-8000-000000000003' $$,
  '42501',
  null,
  'a self roll cannot be revealed at all, even with its own secret'
);
select lives_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":12,"success":null,"hit":null}', total = 12, success = null, salt = repeat('b', 64)
      where id = '11111111-0000-4000-8000-000000000021' $$,
  'the one allowed change: result and salt from null to the secret'
);
select throws_ok(
  $$ update public.rolls set total = 13 where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'once revealed, the total cannot change'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":20,"success":null,"hit":null}', total = 20
      where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'once revealed, the result cannot change'
);
select throws_ok(
  $$ update public.rolls set salt = repeat('c', 64) where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'once revealed, the salt cannot change'
);
select throws_ok(
  $$ update public.rolls set salt = null where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'a revealed roll cannot be sealed again'
);
select throws_ok(
  $$ update public.rolls set commitment = repeat('d', 64) where id = '11111111-0000-4000-8000-000000000021' $$,
  '42501',
  null,
  'once revealed, the commitment cannot change'
);
select lives_ok(
  $$ update public.rolls set total = 12 where id = '11111111-0000-4000-8000-000000000021' $$,
  'writing the same values again changes nothing and is allowed'
);
select throws_ok(
  $$ update public.rolls set total = total where id = '22222222-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'a public roll admits no update at all, not even a no-op'
);

-- A gm who is no longer a gm loses the gm secrets and keeps her own self secrets.
update public.campaign_members set role = 'player'
  where campaign_id = 'a0000000-0000-0000-0000-000000000001' and user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(
  (select array_agg(roll_id::text order by roll_id) from public.roll_secrets
    where roll_id in ('11111111-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003')),
  array['11111111-0000-4000-8000-000000000003'],
  'a demoted gm no longer reads gm secrets, not even those of her own rolls, but still reads her self secrets'
);
reset role;

-- The commitment in SQL is the one the browser computes: the pinned vector of the TypeScript tests.
select is(
  public.roll_commitment(
    'd0000000-0000-4000-8000-000000000004',
    '2d20kh1+5>=15',
    '{"dice":[{"term":0,"sides":20,"value":14,"discarded":false},{"term":0,"sides":20,"value":3,"discarded":true}],"total":19,"success":true,"hit":null}',
    '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f'
  ),
  '4a37ed562206e5bf3cd538f613580cd3a9fac86e67d7729e041575d9e4b7848e',
  'the commitment computed in SQL matches the pinned vector of the client'
);
select is(
  public.roll_commitment('d0000000-0000-4000-8000-000000000004', 'ñ', '{}', repeat('b', 64)),
  encode(sha256(
    '\x0000000e62656469616e2e726f6c6c2e7631'::bytea
    || '\x00000024'::bytea || convert_to('d0000000-0000-4000-8000-000000000004', 'UTF8')
    || '\x00000002c3b1'::bytea
    || '\x00000002'::bytea || convert_to('{}', 'UTF8')
    || '\x00000040'::bytea || convert_to(repeat('b', 64), 'UTF8')
  ), 'hex'),
  'lengths count bytes, not characters'
);

-- Attacks on a secret, with the roles the AI gm will use.
update public.campaign_members set role = 'gm'
  where campaign_id = 'a0000000-0000-0000-0000-000000000001' and user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select lives_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000051', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 9) $$,
  'a gm roll to attack, still sealed'
);
select throws_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000052', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 9, repeat('b', 64), '{"dice":[],"total":10,"success":null,"hit":null}', 9) $$,
  '23514',
  null,
  'a secret whose text is not its outcome is refused'
);
select throws_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000054', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 9, repeat('b', 64), null, 10) $$,
  '23514',
  null,
  'a secret whose total differs from its outcome is refused'
);
select throws_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000055', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 9, repeat('b', 64), null, null, true) $$,
  '23514',
  null,
  'a secret whose verdict differs from its outcome is refused'
);
select throws_ok(
  $$ insert into public.roll_secrets (roll_id, outcome, outcome_text, total, salt)
     values ('11111111-0000-4000-8000-000000000051', '{"dice":[],"total":18,"success":null,"hit":null}',
             '{"dice":[],"total":18,"success":null,"hit":null}', 18, repeat('b', 64)) $$,
  '42501',
  null,
  'another secret cannot be put under a roll, whatever its result'
);
select throws_ok(
  $$ delete from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000051' $$,
  '42501',
  'a roll secret cannot be deleted on its own',
  'a secret cannot be deleted before the reveal (replace attack)'
);
set local role service_role;
select throws_ok(
  $$ delete from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000051' $$,
  '42501',
  'permission denied for table roll_secrets',
  'the service role cannot delete a secret'
);
select throws_ok($$ truncate public.roll_secrets $$, '42501', 'permission denied for table roll_secrets', 'the service role cannot truncate the secrets');
select throws_ok($$ truncate public.rolls $$, '42501', 'permission denied for table rolls', 'the service role cannot truncate the rolls');
select throws_ok(
  $$ select public.insert_hidden_roll(
       jsonb_build_object(
         'id', '11111111-0000-4000-8000-000000000053', 'campaign_id', 'a0000000-0000-0000-0000-000000000001',
         'actor_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'spec', '1d20', 'purpose', '', 'outcome', null,
         'total', null, 'success', null, 'anim_seed', 5, 'visibility', 'gm', 'commitment', repeat('a', 64),
         'salt', null, 'source', 'server', 'request_key', gen_random_uuid()),
       jsonb_build_object('outcome', '{"dice":[],"total":9,"success":null,"hit":null}'::jsonb,
         'outcome_text', '{"dice":[],"total":9,"success":null,"hit":null}', 'total', 9, 'success', null, 'salt', repeat('b', 64))) $$,
  '42501',
  null,
  'a secret that does not hash to the commitment is refused, and the roll with it'
);
select is((select count(*)::int from public.rolls where id = '11111111-0000-4000-8000-000000000053'), 0, 'leaving no roll behind');
reset role;
select throws_ok($$ truncate public.roll_secrets $$, '42501', 'rolls cannot be truncated', 'not even the owner can truncate the secrets');
select throws_ok($$ truncate public.rolls cascade $$, '42501', 'rolls cannot be truncated', 'nor the rolls');

-- Revealed, then attacked.
select is(
  (select (public.reveal_roll('11111111-0000-4000-8000-000000000051', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')).total),
  9,
  'the attacked roll is revealed'
);
select throws_ok(
  $$ delete from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000051' $$,
  '42501',
  'a roll secret cannot be deleted on its own',
  'a secret cannot be deleted after the reveal either'
);
select throws_ok(
  $$ insert into public.roll_secrets (roll_id, outcome, outcome_text, total, salt)
     values ('11111111-0000-4000-8000-000000000051', '{"dice":[],"total":18,"success":null,"hit":null}',
             '{"dice":[],"total":18,"success":null,"hit":null}', 18, repeat('b', 64)) $$,
  '42501',
  null,
  'no other secret can be put under a revealed roll'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":18,"success":null,"hit":null}', total = 18
      where id = '11111111-0000-4000-8000-000000000051' $$,
  '42501',
  null,
  'a revealed roll takes no other result'
);
select is(
  (select total from public.rolls where id = '11111111-0000-4000-8000-000000000051'),
  9,
  'and shows the result it had'
);

-- Even if a secret were tampered with behind the triggers, a revealed roll keeps its result.
select lives_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000071', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 9) $$,
  'a gm roll for the last line of defence'
);
select is(
  (select (public.reveal_roll('11111111-0000-4000-8000-000000000071', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')).total),
  9,
  'revealed'
);
alter table public.roll_secrets disable trigger roll_secrets_guard;
update public.roll_secrets
  set outcome = '{"dice":[],"total":18,"success":null,"hit":null}',
      outcome_text = '{"dice":[],"total":18,"success":null,"hit":null}', total = 18
  where roll_id = '11111111-0000-4000-8000-000000000071';
alter table public.roll_secrets enable trigger roll_secrets_guard;
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":18,"success":null,"hit":null}', total = 18
      where id = '11111111-0000-4000-8000-000000000071' $$,
  '42501',
  null,
  'a revealed roll takes no result, not even the one a tampered secret holds'
);
select is(
  (select (public.reveal_roll('11111111-0000-4000-8000-000000000071', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')).total),
  9,
  'revealing again does not look at the secret and returns the result it had'
);
alter table public.roll_secrets disable trigger roll_secrets_no_delete;
delete from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000071';
alter table public.roll_secrets enable trigger roll_secrets_no_delete;
select throws_ok(
  $$ insert into public.roll_secrets (roll_id, outcome, outcome_text, total, salt)
     values ('11111111-0000-4000-8000-000000000071', '{"dice":[],"total":9,"success":null,"hit":null}',
             '{"dice":[],"total":9,"success":null,"hit":null}', 9, repeat('b', 64)) $$,
  '42501',
  null,
  'a revealed roll takes no secret, not even its own'
);

-- Rolls are not deleted on their own.
select throws_ok(
  $$ delete from public.rolls where id = '11111111-0000-4000-8000-000000000051' $$,
  '42501',
  'a roll cannot be deleted on its own',
  'a revealed roll cannot be deleted'
);
select lives_ok(
  $$ select public.tmp_hidden('11111111-0000-4000-8000-000000000061', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 9) $$,
  'a sealed roll to retire'
);
select throws_ok(
  $$ delete from public.rolls where id = '11111111-0000-4000-8000-000000000061' $$,
  '42501',
  'a roll cannot be deleted on its own',
  'a sealed roll cannot be deleted, so none can be retired after being seen'
);
select throws_ok(
  $$ delete from public.rolls where id = '22222222-0000-4000-8000-000000000001' $$,
  '42501',
  'a roll cannot be deleted on its own',
  'nor a public one'
);
set local role service_role;
select throws_ok(
  $$ delete from public.rolls where id = '11111111-0000-4000-8000-000000000061' $$,
  '42501',
  null,
  'the service role cannot delete a roll'
);
reset role;

-- A deleted account takes its rolls and their secrets with it, as before.
select is(
  (select count(*)::int from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000002'),
  1,
  'a player has a secret'
);
delete from auth.users where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
select is(
  (select count(*)::int from public.rolls where actor_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd')
  + (select count(*)::int from public.roll_secrets where roll_id = '11111111-0000-4000-8000-000000000002'),
  0,
  'deleting the account deletes the rolls and the secrets'
);

-- Cascades.
delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.roll_secrets),
  0,
  'deleting a campaign deletes its secrets'
);

select * from finish();
rollback;
