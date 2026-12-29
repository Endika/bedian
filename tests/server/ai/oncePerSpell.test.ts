import { expect, test } from 'vitest';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import { oncePerSpell } from '../../../src/server/ai/oncePerSpell';
import { fail, succeed } from '../../../src/server/ai/toolResult';

const context = { userId: 'gm', campaignId: 'c', boardId: 'b' };
const call = (name: string, args: ToolCall['args'] = {}): ToolCall => ({ id: 'x', name, args });

/** `cast_spell` is whole when it names a spell. */
const table = () =>
  oncePerSpell(async (_context, asked) =>
    succeed(asked, asked.args.spellId === undefined ? {} : { cast: '{}' }),
  );
const whole = call('cast_spell', { spellId: 'fireball' });
const applied = {
  ok: false,
  code: 'spell_applied',
  detail:
    'the spell just cast has rolled and applied all of its damage or healing already, and goes on doing what it does each turn. Only if this comes from something else, send this same call again',
};

test.each([
  ['damage', call('apply_damage')],
  ['healing', call('heal')],
  ['what it does each turn', call('lasting_effect')],
  ['an attack made up', call('attack', { bonus: 7 })],
  ['a save made up', call('force_save', { dc: 15 })],
])('%s after a whole spell is doubted once', async (_what, again) => {
  const run = table();
  expect(await run(context, again)).toMatchObject({ ok: true });
  await run(context, whole);
  expect(await run(context, again)).toMatchObject(applied);
  expect(await run(context, again)).toMatchObject({ ok: true });
});

test('what cannot be the spell again goes on', async () => {
  const run = table();
  await run(context, whole);
  for (const other of [
    call('attack', { weaponId: 'dagger' }),
    call('attack', { dc: 15 }),
    call('force_save', { entry: 'Aliento' }),
    call('force_save', { bonus: 7 }),
    call('set_condition'),
  ]) {
    expect(await run(context, other)).toMatchObject({ ok: true });
  }
  expect(await run(context, call('heal'))).toMatchObject(applied);
});

test('a spell that only spends its slot is still to be resolved', async () => {
  const run = table();
  await run(context, whole);
  await run(context, call('cast_spell'));
  expect(await run(context, call('heal'))).toMatchObject({ ok: true });
});

test.each([
  'second-wind',
  'lay-on-hands',
  'bonus-strike',
  'flurry-of-blows',
  'flurry-strike',
  'breath-cone',
  'breath-line',
  'fires-burn',
])('healing after "%s" is doubted once', async (action) => {
  const run = table();
  await run(context, call('take_action', { action }));
  expect(await run(context, call('heal'))).toMatchObject({
    ok: false,
    code: 'spell_applied',
    detail:
      'the feature just used has rolled and applied all of its damage or healing already. Only if this comes from something else, send this same call again',
  });
  expect(await run(context, call('heal'))).toMatchObject({ ok: true });
});

test.each(['channel-divinity', 'dash'])('what "%s" does is still to be applied', async (action) => {
  const run = table();
  await run(context, call('take_action', { action }));
  expect(await run(context, call('heal'))).toMatchObject({ ok: true });
});

test('a feature that was refused has healed nobody', async () => {
  const run = oncePerSpell(async (_context, asked) =>
    asked.name === 'take_action' ? fail(asked, 'out_of_range') : succeed(asked, {}),
  );
  await run(context, call('take_action', { action: 'lay-on-hands' }));
  expect(await run(context, call('heal'))).toMatchObject({ ok: true });
});
