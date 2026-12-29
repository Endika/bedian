begin;
select plan(36);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com');
insert into public.feedback_readers values ('cccccccc-cccc-cccc-cccc-cccccccccccc');

create function pg_temp.become(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;

set local role anon;
select throws_ok($$ select * from public.feedback $$, '42501', null, 'without an account nobody reads');
select throws_ok($$ select public.send_feedback('bug', 'x', null) $$, '42501', null, 'nor sends');
select throws_ok($$ select public.settle_feedback(gen_random_uuid(), true) $$, '42501', null, 'nor settles');
select throws_ok($$ select public.delete_feedback(gen_random_uuid()) $$, '42501', null, 'nor deletes');
select throws_ok($$ select public.reads_feedback() $$, '42501', null, 'nor asks who reads');
select throws_ok($$ select * from public.export_feedback() $$, '42501', null, 'nor takes any away');

set local role authenticated;
select pg_temp.become('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select isnt(public.send_feedback('bug', '  La puerta no abre.  ', '{"path":"/mesa"}'), null, 'a person sends what fails');
select isnt(public.send_feedback('idea', 'Más mapas', null), null, 'and an idea, without what they had on screen');
select is((select message from public.feedback where kind = 'bug'), 'La puerta no abre.', 'the message is kept without the blanks around it');
select throws_ok($$ select public.send_feedback('rant', 'x', null) $$, '23514', null, 'another kind is refused');
select throws_ok($$ select public.send_feedback('bug', '   ', null) $$, '23514', null, 'a blank message too');
select throws_ok($$ select public.send_feedback('bug', repeat('x', 2001), null) $$, '23514', null, 'and one too long');
select lives_ok($$ select public.send_feedback('praise', repeat('x', 2000), null) $$, 'the longest one goes');
select throws_ok($$ select public.send_feedback('bug', 'x', '[]') $$, '23514', null, 'the moment is an object');
select throws_ok($$ select public.send_feedback('bug', 'x', jsonb_build_object('a', repeat('x', 400000))) $$, '23514', null, 'and not a huge one');
select is(public.reads_feedback(), false, 'a person is not a reader');
select is(public.settle_feedback((select id from public.feedback where kind = 'bug'), true), false, 'and cannot settle even their own');
select is(public.delete_feedback((select id from public.feedback where kind = 'bug')), false, 'nor delete it');
select throws_ok($$ insert into public.feedback (user_id, kind, message) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bug', 'x') $$, '42501', null, 'nobody writes the table directly');
select throws_ok($$ update public.feedback set message = 'x' $$, '42501', null, 'nor changes it');
select throws_ok($$ insert into public.feedback_readers values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$, '42501', null, 'nobody makes themselves a reader');
select throws_ok($$ select * from public.feedback_readers $$, '42501', null, 'nor learns who is one');

select pg_temp.become('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is((select count(*)::int from public.feedback), 0, 'another person reads nothing of it');

select pg_temp.become('cccccccc-cccc-cccc-cccc-cccccccccccc');
select is(public.reads_feedback(), true, 'a reader knows they are one');
select is((select count(*)::int from public.feedback), 3, 'and reads it all');
select is((select count(*)::int from public.export_feedback()), 0, 'but takes away only their own');
select is(public.settle_feedback((select id from public.feedback where kind = 'bug'), true), true, 'they settle one');
select is((select array_agg(kind) from public.feedback where settled_at is not null), array['bug'], 'only that one');
select public.settle_feedback((select id from public.feedback where kind = 'bug'), false);
select is((select count(*)::int from public.feedback where settled_at is not null), 0, 'and open it again');
select is(public.delete_feedback((select id from public.feedback where kind = 'bug')), false, 'one that waits is not deleted');
select public.settle_feedback((select id from public.feedback where kind = 'bug'), true);
select is(public.delete_feedback((select id from public.feedback where kind = 'bug')), true, 'a settled one is');
select is((select array_agg(kind order by kind) from public.feedback), array['idea', 'praise'], 'only that one');
select is(public.delete_feedback(gen_random_uuid()), false, 'and one that is not there is not deleted');

select pg_temp.become('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is((select count(*)::int from public.export_feedback()), 2, 'a person takes away what they sent');
select throws_ok($$ select public.send_feedback('idea', 'x', null) from generate_series(1, 19) $$, '54000', null, 'twenty a day is the most');

reset role;
delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is((select count(*)::int from public.feedback), 0, 'what they sent goes with the account');

select * from finish();
rollback;
