import { describe, expect, test } from 'vitest';
import { createLostHold } from '../../../src/server/combat/lostHold';
import { bodyOf, fight, goblin } from './fight';
import { ANA, ARIA, BRAN, CAMPAIGN, GM, GOB1, GOB2, ORC } from './world';

/** The first goblin held, beside Aria; its turn comes after hers. */
async function held(change: (w: Awaited<ReturnType<typeof fight>>) => void = () => undefined) {
  const w = await fight();
  w.token(GOB1).conditions = ['grappled', 'poisoned'];
  w.token(BRAN).x = 0;
  change(w);
  const pass = () =>
    w.endTurn(ANA, { campaignId: CAMPAIGN, requestKey: w.nextKey(), round: 1, position: 1 });
  const freed = () =>
    w
      .lines()
      .map((line) => bodyOf(line))
      .filter(({ what }) => what === 'condition_off');
  return { ...w, pass, freed };
}
const at = (w: Awaited<ReturnType<typeof fight>>, id: string, x: number) =>
  Object.assign(w.token(id), { x });
/** Both goblins held, far from everybody, in the same turn. */
const together = (w: Awaited<ReturnType<typeof fight>>) => {
  at(w, GOB1, 10);
  Object.assign(w.token(GOB2), { x: 11, conditions: ['grappled'] });
  w.row(GOB2).position = w.row(GOB1).position;
};

describe('a creature that is grappled, as its turn begins', () => {
  test('stays so while a rival that can act is beside it', async () => {
    const w = await held();
    expect(await w.pass()).toMatchObject({ ok: true });
    expect(w.token(GOB1).conditions).toStrictEqual(['grappled', 'poisoned']);
    expect(w.freed()).toStrictEqual([]);
  });

  test('is free, of that alone, when whoever held it went away', async () => {
    const w = await held((one) => at(one, GOB1, 10));
    expect(await w.pass()).toMatchObject({ ok: true, position: w.row(GOB1).position });
    expect(w.token(GOB1).conditions).toStrictEqual(['poisoned']);
    expect(w.freed()).toMatchObject([{ condition_id: 'grappled', who: { token_id: GOB1 } }]);
  });

  test('is free when whoever held it cannot act or is of its own side', async () => {
    const stunned = await held((one) => {
      one.token(ARIA).conditions = ['stunned'];
    });
    await stunned.pass();
    expect(stunned.token(GOB1).conditions).toStrictEqual(['poisoned']);
    const friend = await held((one) => {
      at(one, GOB1, 10);
      at(one, GOB2, 11);
    });
    await friend.pass();
    expect(friend.token(GOB1).conditions).toStrictEqual(['poisoned']);
  });

  test('is held from as far as its rival reaches', async () => {
    const arms = async (reachFeet: number, x: number) => {
      const w = await held((one) => {
        at(one, GOB1, x);
        const [claws] = goblin.attacks ?? [];
        one.fighters.fighters.set(ARIA, {
          ...goblin,
          attacks: claws ? [{ ...claws, reachFeet }] : [],
        });
      });
      await w.pass();
      return w.token(GOB1).conditions.includes('grappled');
    };
    expect(await arms(10, 3)).toBe(true);
    expect(await arms(10, 4)).toBe(false);
    expect(await arms(0, 2)).toBe(true);
  });

  test('is free along with those that share its turn', async () => {
    const w = await held(together);
    await w.pass();
    expect(w.token(GOB1).conditions).toStrictEqual(['poisoned']);
    expect(w.token(GOB2).conditions).toStrictEqual([]);
    expect(w.freed()).toHaveLength(2);
  });

  test('is not looked at as the turn ends', async () => {
    const w = await held((one) => {
      at(one, GOB1, 10);
      one.passTo(GOB1);
    });
    const { position } = w.row(GOB1);
    await w.endTurn(GM, { campaignId: CAMPAIGN, requestKey: w.nextKey(), round: 1, position });
    expect(w.token(GOB1).conditions).toStrictEqual(['grappled', 'poisoned']);
  });
});

test('one that is not grappled writes nothing', async () => {
  const w = await held((one) => {
    at(one, GOB1, 10);
    one.token(GOB1).conditions = ['poisoned'];
  });
  await w.pass();
  expect(w.freed()).toStrictEqual([]);
  expect(w.token(ORC).conditions).toStrictEqual([]);
});

describe('when the board moves under it', () => {
  type Reason = 'stale' | 'turn_moved' | 'replayed';
  const failing = async (...reasons: Reason[]) => failingWith((one) => at(one, GOB1, 10), reasons);
  const failingWith = async (change: Parameters<typeof held>[0], reasons: Reason[]) => {
    const w = await held(change);
    const { apply } = w.combats;
    let tries = 0;
    w.combats.apply = async (input) => {
      tries += 1;
      expect(input).toMatchObject({ sheets: [], spent: [] });
      const reason = reasons.shift();
      return reason ? { applied: false, reason } : apply(input);
    };
    return { reply: await w.pass(), tries, freed: w.freed().length };
  };

  test('is freed at the second try, and fails at the third', async () => {
    expect(await failing('stale')).toMatchObject({ reply: { ok: true }, tries: 2, freed: 1 });
    expect(await failing('stale', 'stale')).toMatchObject({
      reply: { ok: false, error: 'unavailable' },
      tries: 2,
    });
  });

  test('leaves the turn as another left it', async () => {
    expect(await failing('replayed')).toMatchObject({ reply: { ok: true }, tries: 1, freed: 0 });
    expect(await failing('turn_moved')).toMatchObject({ reply: { ok: true }, tries: 1 });
    expect(await failingWith(together, ['turn_moved'])).toMatchObject({ tries: 1, freed: 0 });
  });

  test('nothing is left to free on a board or for a creature that is gone', async () => {
    const w = await held();
    const from = (load: typeof w.boards.load) =>
      createLostHold({ ...w.aiDeps, store: { ...w.boards, load } });
    const combat = { boardId: w.BOARD } as never;
    expect(await from(async () => null)({} as never, combat, GOB1)).toBe('none');
    expect(await from(w.boards.load)({} as never, combat, 'gone')).toBe('none');
  });
});
