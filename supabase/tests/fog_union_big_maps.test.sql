begin;
select plan(3);

select is(
  public.fog_union(encode(decode(repeat('01', 100), 'hex'), 'base64'), encode(decode(repeat('02', 100), 'hex'), 'base64')),
  replace(encode(decode(repeat('03', 100), 'hex'), 'base64'), E'\n', ''),
  'the union of two big memories is on one line'
);
select ok(
  public.fog_union(encode(decode(repeat('01', 100), 'hex'), 'base64'), encode(decode(repeat('02', 100), 'hex'), 'base64')) !~ E'\n',
  'with no line breaks'
);
select ok(
  public.fog_union(encode(decode(repeat('01', 100), 'hex'), 'base64'), encode(decode(repeat('02', 100), 'hex'), 'base64')) ~ '^[A-Za-z0-9+/]*={0,2}$',
  'so that it passes the check of the memory'
);

select * from finish();
rollback;
