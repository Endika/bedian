import { describe, expect, test, vi } from 'vitest';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { caster } from './caster';
import { bodyOf, ok, refused, rollLinesOf } from './fight';
import { ARIA, BRAN, GOB1, GOB2, SHADE } from './world';

const custom = (what: object) => ({ custom: { abilityId: 'dex', dc: 20, ...what } });

describe('who a saving throw may be asked of', () => {
  test('is a creature that is up, not one that is down', async () => {
    const w = await caster();
    w.token(GOB2).hpCurrent = 0;
    expect(await w.cast([GOB2])).toStrictEqual(refused('invalid_target'));
    expect(w.requests()).toHaveLength(0);
  });
});

describe('the damage of a saving throw', () => {
  test('is rolled in the name of the caster the group sees, and of none it does not', async () => {
    const seen = await caster();
    seen.roll(10, 5);
    ok(await seen.cast([ARIA]));
    expect(seen.requests()[0]).toMatchObject({ purpose: 'Daño de Goblin', visibility: 'public' });
    const hidden = await caster();
    hidden.token(GOB1).hidden = true;
    hidden.roll(10, 5);
    ok(await hidden.cast([ARIA]));
    expect(hidden.requests()[0]).toMatchObject({ purpose: 'Daño', visibility: 'gm' });
  });

  test('is never below nothing, however low the dice and the modifier', async () => {
    const w = await caster();
    w.roll(2, 1);
    const reply = await w.cast([ARIA], custom({ damage: '1d4-9', damageTypeId: 'fire' }));
    expect(reply).toMatchObject({ saves: [{ outcome: 'failure', damage: 0 }] });
    expect(w.token(ARIA).hpCurrent).toBe(10);
  });

  test('is halved to the number below on a success', async () => {
    const w = await caster();
    w.roll(11, 15);
    expect(await w.cast([ARIA])).toMatchObject({ saves: [{ outcome: 'success', damage: 5 }] });
    expect(w.token(ARIA).hpCurrent).toBe(5);
  });

  test('writes no change to a target whose defences leave nothing of it', async () => {
    const w = await caster();
    w.fighters.fighters.set(BRAN, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      defences: { immunities: ['fire'], resistances: [], vulnerabilities: [] },
    });
    const real = w.combats.apply;
    const written: unknown[] = [];
    w.combats.apply = async (input) => {
      written.push(input.tokens, input.sheets);
      return real(input);
    };
    w.roll(10, 1);
    ok(await w.cast([BRAN]));
    expect(written).toStrictEqual([[], []]);
  });

  test('puts a character that falls to the ground unconscious, whatever the effect gives', async () => {
    const w = await caster();
    w.roll(10, 5);
    await w.cast([ARIA]);
    expect(w.token(ARIA).conditions).toStrictEqual(['unconscious']);
  });
});

describe('the condition of a saving throw', () => {
  const frightening = (what: object = {}) => custom({ dc: 10, conditionId: 'frightened', ...what });
  const conditionLines = (w: Awaited<ReturnType<typeof caster>>) =>
    w
      .lines()
      .filter(({ body }) => bodyOf({ body }).what === 'condition_on')
      .map(({ body }) => bodyOf({ body }).condition_id);

  test('is not given, nor told, to one that saves', async () => {
    const w = await caster();
    w.roll(19);
    await w.cast([ARIA], frightening());
    expect(w.token(ARIA).conditions).toStrictEqual([]);
    expect(conditionLines(w)).toStrictEqual([]);
  });

  test('is not given to one that saves and falls from the half of the damage', async () => {
    const w = await caster();
    w.roll(19);
    await w.cast([ARIA], frightening({ damage: '30', damageTypeId: 'fire', halfOnSuccess: true }));
    expect(w.token(ARIA)).toMatchObject({ hpCurrent: 0, conditions: ['unconscious'] });
    expect(conditionLines(w)).toStrictEqual(['unconscious']);
  });

  test('is kept once for one that has it already and falls', async () => {
    const w = await caster();
    Object.assign(w.token(ARIA), { conditions: ['frightened'], hpCurrent: 2 });
    w.roll(1);
    await w.cast([ARIA], frightening({ dc: 30, damage: '5', damageTypeId: 'fire' }));
    expect(w.token(ARIA).conditions).toStrictEqual(['frightened', 'unconscious']);
  });

  test('is not told twice when the fall gives it as well', async () => {
    const w = await caster();
    Object.assign(w.token(ARIA), { hpCurrent: 2 });
    w.roll(1);
    await w.cast(
      [ARIA],
      frightening({ conditionId: 'unconscious', damage: '5', damageTypeId: 'fire' }),
    );
    expect(w.token(ARIA).conditions).toStrictEqual(['unconscious']);
  });

  test('says nothing of damage when it has none', async () => {
    const w = await caster();
    w.roll(2);
    expect(await w.cast([ARIA], frightening())).toStrictEqual({
      ok: true,
      round: 1,
      position: expect.any(Number),
      saves: [{ tokenId: ARIA, total: 4, natural: 2, outcome: 'failure' }],
    });
  });
});

describe('what a saving throw gives away', () => {
  test('is not the name of the effect of a creature in disguise, which the group sees', async () => {
    const w = await caster();
    w.token(GOB1).cover = { label: 'Mercader', side: 'neutral' };
    w.roll(10, 5);
    await w.cast([ARIA]);
    const [gm, all] = rollLinesOf(w.lines());
    expect(bodyOf(gm as never)).toMatchObject({ label: 'Llamarada' });
    expect(bodyOf(all as never)).not.toHaveProperty('label');
  });
});

describe('the effect that is asked for', () => {
  test('is none for a creature whose stat block has no saves at all', async () => {
    const w = await caster();
    w.fighters.fighters.delete(GOB1);
    expect(await w.cast([ARIA])).toStrictEqual(refused('unknown_attack'));
  });

  test('is called an effect when it is made up, and asks the rules as a creature with one attack', async () => {
    const w = await caster();
    const allowance = vi.spyOn(srdCombat, 'allowance');
    w.roll(10);
    ok(await w.cast([ARIA], custom({ dc: 1 })));
    const [first] = allowance.mock.calls;
    expect(first?.[0]).toStrictEqual({ speedFeet: w.token(GOB1).speedFeet, attacksPerAction: 1 });
    allowance.mockRestore();
    const [all] = w.lines().filter(({ visibility }) => visibility === 'all');
    expect(bodyOf(all as never)).toMatchObject({ what: 'save', label: 'Efecto' });
  });
});

describe('the roll of each saving throw', () => {
  test('is a saving throw told to the group when it sees who rolls it, and to nobody else when it does not', async () => {
    const w = await caster();
    w.roll(10, 5, 5);
    ok(await w.cast([ARIA, SHADE]));
    expect(
      w
        .requests()
        .slice(1)
        .map(({ purpose, visibility }) => [purpose, visibility]),
    ).toStrictEqual([
      ['Salvación', 'public'],
      ['Salvación', 'gm'],
    ]);
  });

  test('is a plain one for a creature that is not in the combat, and so not dodging', async () => {
    const w = await caster();
    w.roll(10, 5);
    ok(await w.cast([SHADE]));
    expect(w.requests().at(-1)?.spec).toBe('1d20+0');
  });

  test('names who rolls it to the group', async () => {
    const w = await caster();
    w.roll(10, 5);
    await w.cast([ARIA]);
    const [line] = rollLinesOf(w.lines());
    expect(bodyOf(line as never)).toMatchObject({ who: { token_id: ARIA, name: 'Aria' } });
  });
});

describe('what a saving throw writes', () => {
  test('is no change at all when it takes nothing and gives nothing', async () => {
    const w = await caster();
    const real = w.combats.apply;
    const seen: unknown[] = [];
    w.combats.apply = async (input) => {
      seen.push(input.tokens, input.sheets);
      return real(input);
    };
    w.roll(19);
    ok(await w.cast([ARIA], custom({ dc: 5 })));
    expect(seen).toStrictEqual([[], []]);
  });

  test('is the hit points alone of a creature that is hurt and does not fall', async () => {
    const w = await caster();
    const real = w.combats.apply;
    const seen: unknown[] = [];
    w.combats.apply = async (input) => {
      seen.push(input.tokens);
      return real(input);
    };
    w.roll(1);
    ok(await w.cast([GOB2], custom({ damage: '3', damageTypeId: 'fire' })));
    expect(seen).toStrictEqual([[{ id: GOB2, hpCurrent: 27 }]]);
  });

  test('is the fall of a dying character as a blow that is not a critical one', async () => {
    const w = await caster();
    Object.assign(w.token(ARIA), { hpCurrent: 0 });
    w.roll(1);
    await w.cast([ARIA], custom({ damage: '3', damageTypeId: 'fire' }));
    expect(w.token(ARIA).deathSaves).toMatchObject({ failures: 1 });
  });
});
