import { expect, test } from 'vitest';
import { awardOfCall } from '../../../src/application/ai/awardCall';
import { type AwardSheet, type AwardWrite, createAward } from '../../../src/server/ai/award';
import { full as srdProfile } from '../../application/ai/contextFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';

const context = { userId: 'gm', campaignId: 'c1', boardId: 'b1' };
const CALL = {
  id: 'call',
  name: 'change_coins',
  args: { characterId: 'k1', amount: 5, currency: 'gp' },
};

function setup(options: { stale?: number; done?: boolean; profileId?: string } = {}) {
  const written: AwardWrite[] = [];
  let reads = 0;
  const run = createAward({
    readCall: awardOfCall,
    profiles: { load: async (id) => (id === 'srd-5.2' ? srdProfile : null) },
    awards: {
      sheet: async (campaignId, characterId): Promise<AwardSheet | null> => {
        if (campaignId !== 'c1' || characterId !== 'k1') return null;
        reads += 1;
        return {
          character: makeCharacter({ name: 'Kaela', coins: { gp: reads } }),
          profileId: options.profileId ?? 'srd-5.2',
          updatedAt: `t${reads}`,
        };
      },
      done: async (campaignId, key) =>
        campaignId === 'c1' && key === 'key' && options.done === true,
      write: async (award) => {
        written.push(award);
        return written.length <= (options.stale ?? 0) ? 'stale' : 'written';
      },
    },
  });
  return { give: (call = CALL) => run(context, call, 'key'), written };
}

test('writes what the character carries over the sheet it read, and says what it was', async () => {
  const { give, written } = setup();
  expect(await give()).toStrictEqual({
    id: 'call',
    name: 'change_coins',
    ok: true,
    data: { character: 'Kaela', what: 'po', amount: 5 },
  });
  expect(written).toStrictEqual([
    {
      campaignId: 'c1',
      requestKey: 'key',
      character: makeCharacter({ name: 'Kaela', coins: { gp: 6 } }),
      updatedAt: 't1',
      line: { of: 'coins', what: 'po', amount: 5 },
    },
  ]);
});

test('tells the reading of the call whether the combat has yet to begin', async () => {
  const asked: unknown[] = [];
  const run = createAward({
    readCall: (...args) => {
      asked.push(args[3]);
      return { ok: false, code: 'combat_first', detail: 'open the fight' };
    },
    profiles: { load: async () => srdProfile },
    awards: {
      sheet: async () => ({ character: makeCharacter({}), profileId: 'srd-5.2', updatedAt: 't' }),
      done: async () => false,
      write: async () => 'written',
    },
  });
  expect(await run(context, CALL, 'key', true)).toMatchObject({ ok: false, code: 'combat_first' });
  expect(asked).toStrictEqual([true]);
});

test('works it out again over a sheet that changed meanwhile, and gives up after three times', async () => {
  const twice = setup({ stale: 2 });
  expect(await twice.give()).toMatchObject({ ok: true });
  expect(twice.written[2]).toMatchObject({ character: { coins: { gp: 8 } }, updatedAt: 't3' });
  const always = setup({ stale: 9 });
  expect(await always.give()).toMatchObject({ ok: false, code: 'conflict' });
  expect(always.written).toHaveLength(3);
});

test('an award that was made is not made again', async () => {
  const { give, written } = setup({ done: true });
  expect(await give()).toMatchObject({ ok: true, data: {} });
  expect(written).toStrictEqual([]);
});

test('is refused with the reason, and nothing is written', async () => {
  const { give, written } = setup();
  const poor = { ...CALL, args: { ...CALL.args, amount: -500 } };
  expect(await give(poor)).toMatchObject({
    ok: false,
    code: 'not_enough_coins',
    detail: expect.stringContaining('not enough'),
  });
  const stranger = { ...CALL, args: { ...CALL.args, characterId: 'k2' } };
  expect(await give(stranger)).toMatchObject({ ok: false, code: 'character_not_found' });
  expect(await setup({ profileId: 'other' }).give()).toMatchObject({
    ok: false,
    code: 'unavailable',
  });
  expect(written).toStrictEqual([]);
});
