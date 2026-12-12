begin;
select plan(85);

-- alice owns the table and is its gm; bob is a second gm who does not own it; dan is a player;
-- carol is nobody here; erin owns another table.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'gm'),
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

-- A physical roll as the function stores it: public, source physical, seed 0. The dice are given as
-- (sides, value) pairs in json.
create function public.tmp_physical(
  p_actor uuid, p_dice jsonb, p_visibility text default 'public', p_seed bigint default 0,
  p_key uuid default gen_random_uuid(), p_campaign uuid default 'a0000000-0000-0000-0000-000000000001'
)
returns void language sql as $$
  insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, visibility, source, request_key,
                            commitment, salt)
  values (
    p_campaign, p_actor, '1d20',
    jsonb_build_object('dice', p_dice, 'total', 7, 'success', null, 'hit', null), 7, p_seed,
    p_visibility, 'physical', p_key,
    case when p_visibility = 'public' then null else repeat('a', 64) end,
    case when p_visibility = 'public' then null else repeat('b', 64) end
  );
$$;

select has_column('public', 'campaigns', 'allow_physical_dice', 'a campaign has the option');
select col_type_is('public', 'campaigns', 'allow_physical_dice', 'boolean', 'it is a boolean');
select col_not_null('public', 'campaigns', 'allow_physical_dice', 'it is never null');
select col_default_is('public', 'campaigns', 'allow_physical_dice', 'false', 'and it is off by default');
select is(
  (select allow_physical_dice from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  false,
  'a new table does not allow physical dice'
);
select is(
  (select array_agg(column_name::text order by column_name) from information_schema.column_privileges where table_schema = 'public' and table_name = 'campaigns' and grantee = 'authenticated' and privilege_type = 'UPDATE'),
  array['title'],
  'authenticated can still update only the title'
);
select ok(
  has_function_privilege('authenticated', 'public.set_physical_dice(uuid, boolean)', 'execute'),
  'a signed-in person can call the function'
);
select ok(
  not has_function_privilege('anon', 'public.set_physical_dice(uuid, boolean)', 'execute'),
  'anon cannot call it'
);
select ok(
  not has_function_privilege('public', 'public.set_physical_dice(uuid, boolean)', 'execute'),
  'nobody gets it by default'
);
select ok(
  (select prosecdef from pg_proc where oid = 'public.set_physical_dice(uuid, boolean)'::regprocedure),
  'it runs as its owner and checks the role itself'
);
select ok(
  (select count(*) = 1 from pg_constraint where conrelid = 'public.rolls'::regclass and conname = 'rolls_physical_check'),
  'a physical roll has its own check on the table'
);
set local role service_role;
select throws_ok(
  $$ select public.tmp_physical('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[{"sides":20,"value":5,"term":0,"discarded":false}]'::jsonb) $$,
  '42501',
  null,
  'a physical roll is refused while the option is off, even for the gm'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":20,"value":5,"term":0,"discarded":false}]'::jsonb) $$,
  '42501',
  null,
  'and for a player'
);
reset role;
select is(
  (select count(*)::int from public.rolls),
  0,
  'nothing was stored'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select public.set_physical_dice('a0000000-0000-0000-0000-000000000001', true) $$,
  '42501',
  null,
  'a player cannot turn the option on'
);
select throws_ok(
  $$ update public.campaigns set allow_physical_dice = true where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'nor with a plain update'
);
select is(
  (select allow_physical_dice from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  false,
  'a player reads it as off'
);
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select throws_ok(
  $$ select public.set_physical_dice('a0000000-0000-0000-0000-000000000001', true) $$,
  '42501',
  null,
  'someone who is not at the table cannot turn it on'
);
select is(
  (select count(*)::int from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  0,
  'and does not even see the table'
);
set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select throws_ok(
  $$ select public.set_physical_dice('a0000000-0000-0000-0000-000000000001', true) $$,
  '42501',
  null,
  'the gm of another table cannot turn it on'
);
select throws_ok(
  $$ select public.set_physical_dice('00000000-0000-0000-0000-00000000dead', true) $$,
  '42501',
  null,
  'a table that does not exist answers the same'
);
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok(
  $$ update public.campaigns set allow_physical_dice = true where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'even the owner cannot flip it with a plain update'
);
select throws_ok(
  $$ select public.set_physical_dice('a0000000-0000-0000-0000-000000000001', null) $$,
  '42501',
  null,
  'a null is not an answer'
);
select is(
  public.set_physical_dice('a0000000-0000-0000-0000-000000000001', true),
  true,
  'the gm turns it on and gets the new value back'
);
select is(
  (select allow_physical_dice from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  true,
  'and it is on'
);
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select allow_physical_dice from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  true,
  'a player reads it as on'
);
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  public.set_physical_dice('a0000000-0000-0000-0000-000000000001', false),
  false,
  'a gm who does not own the table turns it off'
);
select is(
  public.set_physical_dice('a0000000-0000-0000-0000-000000000001', false),
  false,
  'turning it off twice is harmless'
);
select is(
  public.set_physical_dice('a0000000-0000-0000-0000-000000000001', true),
  true,
  'and back on'
);
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ select public.set_physical_dice('a0000000-0000-0000-0000-000000000001', true) $$,
  '42501',
  null,
  'anon cannot turn it on'
);
select throws_ok(
  $$ select allow_physical_dice from public.campaigns $$,
  '42501',
  null,
  'anon cannot read it'
);
select throws_ok(
  $$ update public.campaigns set allow_physical_dice = true where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'nor update it'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, source, request_key) values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 1, 0, 'physical', gen_random_uuid()) $$,
  '42501',
  null,
  'nor write a physical roll'
);
reset role;
select is(
  (select allow_physical_dice from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  true,
  'the option stayed on through all of that'
);
set local role service_role;
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":20,"value":14,"term":0,"discarded":false}]'::jsonb, 'public', 0, '11111111-1111-4111-8111-111111111111') $$,
  'a player stores a physical roll while the option is on'
);
select lives_ok(
  $$ select public.tmp_physical('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[{"sides":6,"value":6,"term":0,"discarded":false}]'::jsonb) $$,
  'the gm stores one too'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":4,"value":1,"term":0,"discarded":false}]'::jsonb) $$,
  'the first face is accepted'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":4,"value":4,"term":0,"discarded":false}]'::jsonb) $$,
  'the last face of a d4 is accepted'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":6,"term":0,"discarded":false}]'::jsonb) $$,
  'the last face of a d6 is accepted'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":8,"value":8,"term":0,"discarded":false}]'::jsonb) $$,
  'the last face of a d8 is accepted'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":10,"value":10,"term":0,"discarded":false}]'::jsonb) $$,
  'the last face of a d10 is accepted'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":12,"value":12,"term":0,"discarded":false}]'::jsonb) $$,
  'the last face of a d12 is accepted'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":20,"value":20,"term":0,"discarded":false}]'::jsonb) $$,
  'the last face of a d20 is accepted'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":100,"value":100,"term":0,"discarded":false}]'::jsonb) $$,
  'the last face of a d100 is accepted'
);
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":3,"term":0,"discarded":false},{"sides":8,"value":8,"term":1,"discarded":false}]'::jsonb) $$,
  'several dice are each checked against their own sides'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":0,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'a zero is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":7,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'one past a d6 is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":4,"value":5,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'one past a d4 is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":20,"value":21,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'one past a d20 is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":100,"value":101,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'one past a d100 is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":-1,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'a negative face is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":6.5,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'a fractional face is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":6.0,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'a face written as 6.0 is refused: the server never writes it'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":"3","term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'a face that is text is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":null,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'a face that is null is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":3,"term":0,"discarded":false},{"sides":4,"value":5,"term":0,"discarded":false}]'::jsonb) $$,
  '23514',
  null,
  'one bad die among good ones refuses the roll'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[]'::jsonb) $$,
  '23514',
  null,
  'a roll with no dice is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"sides":6,"value":3}'::jsonb) $$,
  '23514',
  null,
  'dice that are not a list are refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"value":3}]'::jsonb) $$,
  '23514',
  null,
  'a die with no sides is refused'
);
select throws_ok(
  $$ select public.tmp_physical('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[{"sides":6,"value":3,"term":0,"discarded":false}]'::jsonb, 'gm') $$,
  '23514',
  null,
  'a hidden physical roll for the gm is refused'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":3,"term":0,"discarded":false}]'::jsonb, 'self') $$,
  '23514',
  null,
  'and one for oneself'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":3,"term":0,"discarded":false}]'::jsonb, 'public', 5) $$,
  '23514',
  null,
  'a physical roll has no animation seed'
);
select throws_ok(
  $$ select public.tmp_physical('cccccccc-cccc-cccc-cccc-cccccccccccc', '[{"sides":6,"value":3,"term":0,"discarded":false}]'::jsonb) $$,
  '42501',
  null,
  'someone who is not a member cannot write one'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":3,"term":0,"discarded":false}]'::jsonb, 'public', 0, '11111111-1111-4111-8111-111111111111') $$,
  '23505',
  null,
  'a request key still only rolls once'
);
select throws_ok(
  $$ select public.tmp_physical('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '[{"sides":6,"value":3,"term":0,"discarded":false}]'::jsonb, 'public', 0, gen_random_uuid(), 'e0000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'the option of one table does not open another'
);
reset role;
set local role service_role;
select lives_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key) values ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '1d20', '{"dice":[],"total":9,"success":null,"hit":null}', 9, 77, gen_random_uuid()) $$,
  'a server roll never needed the option'
);
reset role;
select matches(
  (select prosrc from pg_proc where oid = 'public.rolls_check_insert()'::regprocedure),
  'for share',
  'the option is read under a share lock, which a running toggle conflicts with'
);
set local role service_role;
select lives_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', (select jsonb_agg(jsonb_build_object('sides', 6, 'value', 3, 'term', 0, 'discarded', false)) from generate_series(1, 100))) $$,
  'a roll of 100 dice is accepted'
);
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', (select jsonb_agg(jsonb_build_object('sides', 6, 'value', 3, 'term', 0, 'discarded', false)) from generate_series(1, 101))) $$,
  '23514',
  null,
  'a roll of 101 dice is refused'
);
reset role;
select is(
  (select count(*)::int from public.rolls where source = 'physical'),
  12,
  'the accepted physical rolls are stored with their source'
);
create temp table before_toggle as select * from public.rolls;
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok(
  $$ select public.set_physical_dice('a0000000-0000-0000-0000-000000000001', false) $$,
  'the gm turns the option off'
);
reset role;
select is(
  (select count(*)::int from public.rolls where source = 'physical'),
  12,
  'the physical rolls stay when the option goes off'
);
select is(
  (select count(*)::int from (select * from public.rolls except select * from before_toggle) x),
  0,
  'no roll changed'
);
select is(
  (select count(*)::int from (select * from before_toggle except select * from public.rolls) x),
  0,
  'and none went away'
);
set local role service_role;
select throws_ok(
  $$ select public.tmp_physical('dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"sides":6,"value":3,"term":0,"discarded":false}]'::jsonb) $$,
  '42501',
  null,
  'a new physical roll is refused again'
);
select lives_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key) values ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '1d20', '{"dice":[],"total":9,"success":null,"hit":null}', 9, 77, gen_random_uuid()) $$,
  'and a server roll still goes in'
);
reset role;
select throws_ok(
  $$ update public.rolls set total = 1 where source = 'physical' $$,
  '42501',
  null,
  'a physical roll cannot be rewritten'
);
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":1,"success":null,"hit":null}' where source = 'physical' $$,
  '42501',
  null,
  'not even its outcome'
);
select throws_ok(
  $$ update public.rolls set source = 'server' where source = 'physical' $$,
  '42501',
  null,
  'it cannot pass for a server roll'
);
select throws_ok(
  $$ update public.rolls set visibility = 'gm' where source = 'physical' $$,
  '42501',
  null,
  'nor be hidden afterwards'
);
select throws_ok(
  $$ delete from public.rolls where source = 'physical' $$,
  '42501',
  null,
  'nor be deleted on its own'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  (select count(*)::int from public.rolls where source = 'physical'),
  12,
  'a member of the table reads the physical rolls'
);
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select count(*)::int from jsonb_array_elements(public.export_rolls()) r where r ->> 'source' = 'physical'),
  11,
  'the export of a player holds their physical rolls, marked'
);
select is(
  (select count(*)::int from jsonb_array_elements(public.export_rolls()) r where r ->> 'source' = 'physical' and r ->> 'visibility' = 'public' and (r ->> 'anim_seed')::int = 0),
  11,
  'as public rolls with no seed'
);
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is(
  (select count(*)::int from public.rolls),
  0,
  'someone outside the table reads none'
);
reset role;

select * from finish();
rollback;
