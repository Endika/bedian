import { describe, expect, test } from 'vitest';
import { type Aftermath, readAftermath, withAftermath } from '../../../src/server/combat/aftermath';
import { bodyOf, fight } from './fight';
import { ARIA, CAMPAIGN, GM, GOB1, GOB2, ORC, SHADE } from './world';

const ACID: Aftermath = {
  name: 'Flecha ácida',
  casterId: ARIA,
  when: 'end',
  from: 1,
  damage: { dice: '2d4', damageTypeId: 'acid' },
  save: null,
};
const FIRE: Aftermath = {
  ...ACID,
  name: 'Castigo abrasador',
  when: 'start',
  damage: { dice: '1d6', damageTypeId: 'fire' },
  save: { abilityId: 'con', dc: 14 },
};

describe('what comes later, as it is stored', () => {
  test('is read whole, and not at all when a part is no good', () => {
    expect(readAftermath([ACID, FIRE])).toStrictEqual([ACID, FIRE]);
    expect(readAftermath([])).toStrictEqual([]);
    for (const slip of [
      { name: '' },
      { casterId: 'x' },
      { when: 'middle' },
      { from: 0 },
      { damage: { dice: 'much', damageTypeId: 'acid' } },
      { save: { abilityId: 'luck', dc: 1 } },
    ]) {
      expect(readAftermath([{ ...ACID, ...slip }])).toBeNull();
    }
  });

  test('starts again with the same spell of the same caster, and adds to any other', () => {
    const again = { ...ACID, from: 3 };
    expect(withAftermath({ aftermath: [ACID, FIRE] }, again)).toStrictEqual([FIRE, again]);
    const another = { ...ACID, casterId: ORC };
    expect(withAftermath({ aftermath: [ACID] }, another)).toStrictEqual([ACID, another]);
  });
});

describe('what comes later, as the turns go by', () => {
  /** The first goblin with that; `end` passes the turn of that position. */
  async function burning(aftermath: Aftermath[], ...dice: number[]) {
    const w = await fight();
    Object.assign(w.row(GOB1), { aftermath });
    w.roll(...dice);
    const end = (position: number, round = 1) => {
      Object.assign(w.combats.combat as object, { position, round });
      return w.endTurn(GM, { campaignId: CAMPAIGN, requestKey: w.nextKey(), round, position });
    };
    const specs = () => w.requests().map(({ spec }) => spec);
    const left = () => w.row(GOB1).aftermath;
    const hp = () => w.token(GOB1).hpCurrent;
    const { apply } = w.combats;
    const written: unknown[] = [];
    w.combats.apply = async (input) => {
      written.push(input);
      return apply(input);
    };
    return { ...w, end, specs, left, hp, written };
  }

  test('hurts once as that turn ends, with the name of the spell and of its caster', async () => {
    const w = await burning([ACID], 5);
    expect(await w.end(1)).toMatchObject({ ok: true, position: 2 });
    expect(w.specs()).toStrictEqual([]);
    expect(await w.end(2)).toMatchObject({ ok: true, position: 3 });
    expect(w.specs()).toStrictEqual(['2d4']);
    expect([w.hp(), w.token(GOB2).hpCurrent]).toStrictEqual([25, 30]);
    expect(w.left()).toStrictEqual([]);
    expect(w.lines().map(bodyOf)).toContainEqual(
      expect.objectContaining({ what: 'damage', amount: 5, damage_type_id: 'acid' }),
    );
    expect(w.requests()[0]).toMatchObject({ purpose: 'Daño de Aria' });
  });

  test('waits for the round from which it may come', async () => {
    const w = await burning([{ ...ACID, from: 2 }], 5);
    await w.end(2);
    expect([w.hp(), w.left().length]).toStrictEqual([30, 1]);
    await w.end(2, 2);
    expect([w.hp(), w.left().length]).toStrictEqual([25, 0]);
  });

  test('goes on until it is saved, hurting before each save', async () => {
    const w = await burning([FIRE], 3, 1);
    await w.end(1);
    expect(w.specs()).toStrictEqual(['1d6', expect.stringContaining('1d20')]);
    expect([w.hp(), w.left()]).toStrictEqual([27, [FIRE]]);
    w.roll(4, 20);
    await w.end(1, 2);
    expect([w.hp(), w.left()]).toStrictEqual([23, []]);
  });

  test('comes all at once, each blow on what the one before left, and keeps the rest', async () => {
    const more = { ...ACID, name: 'Esfera vitriólica' };
    const w = await burning([ACID, FIRE, more], 5, 6);
    const { version } = w.boards.board;
    await w.end(2);
    expect(w.hp()).toBe(19);
    expect(w.left()).toStrictEqual([FIRE]);
    expect(w.boards.board.version).toBe(version + 1);
  });

  test('stops with who falls to it, and says nothing to who has fallen', async () => {
    const w = await burning([{ ...FIRE, when: 'end' }, ACID], 6);
    w.token(GOB1).hpCurrent = 4;
    await w.end(2);
    expect(w.hp()).toBe(0);
    expect(w.specs()).toStrictEqual(['1d6']);
    expect(w.written).toHaveLength(1);
    expect(await w.end(2, 2)).toMatchObject({ ok: true });
    expect(w.specs()).toStrictEqual(['1d6']);
    expect(w.written).toHaveLength(1);
  });

  test('comes with no caster on the board too', async () => {
    const w = await burning([{ ...ACID, casterId: 'a0000000-0000-4000-8000-0000000000ff' }], 5);
    expect(await w.end(2)).toMatchObject({ ok: true });
    expect(w.hp()).toBe(25);
    expect(w.requests()[0]).toMatchObject({ purpose: 'Daño' });
  });

  test('writes nothing when it harms nobody', async () => {
    const w = await burning([ACID], 5);
    const mine = w.fighters.fighters.get(GOB1);
    w.fighters.fighters.set(GOB1, {
      ...mine,
      defences: { immunities: ['acid'], resistances: [], vulnerabilities: [] },
    } as never);
    const before = w.lines().length;
    await w.end(2);
    expect(w.hp()).toBe(30);
    expect(w.lines().slice(before).map(bodyOf)).not.toContainEqual(
      expect.objectContaining({ what: 'damage' }),
    );
  });

  test('is tried again when the board moves, and never comes twice', async () => {
    const w = await burning([ACID], 5);
    w.combats.beforeApply(() => {
      w.boards.board.version += 1;
    });
    expect(await w.end(2)).toMatchObject({ ok: true });
    expect(w.hp()).toBe(25);
    Object.assign(w.row(GOB1), { aftermath: [ACID] });
    const rolled = w.specs().length;
    expect(await w.end(2)).toMatchObject({ ok: true });
    expect(w.hp()).toBe(25);
    expect(w.specs()).toHaveLength(rolled);
  });

  test('gives up when the board moves again and again, and does nothing when it is gone', async () => {
    const restless = await burning([ACID], 5, 5);
    let tries = 0;
    restless.combats.apply = async () => {
      tries += 1;
      return { applied: false, reason: 'stale' };
    };
    expect(await restless.end(2)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(tries).toBe(2);
    const gone = await burning([ACID], 5);
    const { load } = gone.boards;
    gone.combats.apply = async () => {
      gone.boards.load = async () => {
        gone.boards.load = load;
        return null;
      };
      return { applied: false, reason: 'stale' };
    };
    expect(await gone.end(2)).toMatchObject({ ok: true, position: 3 });
    expect(gone.hp()).toBe(30);
  });

  test('goes on when another request did it first, and stops when somebody passed the turn', async () => {
    const twin = await burning([ACID], 5);
    let tries = 0;
    twin.combats.apply = async () => {
      tries += 1;
      return { applied: false, reason: 'replayed' };
    };
    expect(await twin.end(2)).toMatchObject({ ok: true, position: 3 });
    expect(tries).toBe(1);
    const passed = await burning([ACID], 5);
    passed.combats.apply = async () => {
      Object.assign(passed.combats.combat ?? {}, { position: 4 });
      return { applied: false, reason: 'turn_moved' };
    };
    expect(await passed.end(2)).toMatchObject({ ok: true, position: 4 });
    expect(passed.specs()).toHaveLength(1);
  });

  test('goes no further with the others of that turn when one of them fails', async () => {
    const w = await burning([ACID], 5);
    Object.assign(w.row(GOB2), { aftermath: [ACID] });
    w.dice.failNext('rate_limited');
    expect(await w.end(2)).toStrictEqual({ ok: false, error: 'rate_limited' });
    expect(w.token(GOB2).hpCurrent).toBe(30);
  });

  test.each([
    ['its damage', 1],
    ['its save', 2],
  ])('stops the turn when %s cannot be rolled', async (_, count) => {
    const w = await burning([FIRE], 3, 1);
    w.dice.failOnRequest(w.dice.requests.length + count, 'rate_limited');
    expect(await w.end(1)).toStrictEqual({ ok: false, error: 'rate_limited' });
    expect(w.hp()).toBe(30);
  });

  test('comes after what a kept up spell does', async () => {
    const w = await burning([ACID], 4, 5);
    w.token(SHADE).conditions = ['concentrating'];
    w.kept.push({
      casterId: SHADE,
      effect: {
        name: 'Nube',
        when: 'end',
        save: null,
        damage: { dice: '1d8', damageTypeId: 'poison' },
        halfOnSuccess: false,
        conditionId: null,
        reach: { targetIds: [GOB1] },
        spares: [],
      },
    });
    await w.end(2);
    expect(w.specs()).toStrictEqual(['1d8', '2d4']);
    expect(w.hp()).toBe(21);
  });
});
