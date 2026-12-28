import { describe, expect, test } from 'vitest';
import { createKeepEffect } from '../../../src/server/ai/lastingEffectTool';
import type { KeptEffect } from '../../../src/server/combat/lastingEffects';
import { boardToken } from '../board/boardFixtures';

const ORC = 'a0000000-0000-4000-8000-000000000005';
const ELF = 'a0000000-0000-4000-8000-000000000006';

function setup(concentrates = true) {
  const kept: KeptEffect[] = [];
  const keep = createKeepEffect({
    keep: async (one) => {
      kept.push(one);
      return concentrates;
    },
  });
  const run = (args: Record<string, unknown>, caster = boardToken({ id: ORC })) =>
    keep({ id: 'call', name: 'lasting_effect', args: args as never }, caster);
  return { kept, run };
}

const SPIRITS = { name: 'Espíritus', when: 'end', damage: '3d8', damageType: 'radiant' };

describe('writing down what a spell does turn after turn', () => {
  test('is not for what goes with a hit, which the server puts on by itself', async () => {
    const { kept, run } = setup();
    const curse = { name: 'Maleficio', when: 'hit', damage: '1d6', damageType: 'necrotic' };
    expect(await run({ ...curse, targetIds: [ELF] })).toMatchObject({ code: 'invalid_request' });
    expect(kept).toStrictEqual([]);
  });

  test('keeps it whole, by the token of its caster', async () => {
    const { kept, run } = setup();
    const result = await run({
      ...SPIRITS,
      abilityId: 'wis',
      dc: 14,
      halfOnSuccess: true,
      conditionId: 'prone',
      aroundFeet: 15,
      spareIds: [ELF],
    });
    expect(result).toMatchObject({ ok: true, data: { kept: 'Espíritus' } });
    expect(kept).toStrictEqual([
      {
        casterId: ORC,
        effect: {
          name: 'Espíritus',
          when: 'end',
          save: { abilityId: 'wis', dc: 14 },
          damage: { dice: '3d8', damageTypeId: 'radiant' },
          halfOnSuccess: true,
          conditionId: 'prone',
          reach: { aroundFeet: 15 },
          spares: [ELF],
        },
      },
    ]);
  });

  test('takes what is left out as none, and those it names', async () => {
    const { kept, run } = setup();
    await run({ name: 'Red', when: 'start', conditionId: 'restrained', targetIds: [ELF] });
    expect(kept[0]?.effect).toStrictEqual({
      name: 'Red',
      when: 'start',
      save: null,
      damage: null,
      halfOnSuccess: false,
      conditionId: 'restrained',
      reach: { targetIds: [ELF] },
      spares: [],
    });
  });

  test('places its area, aimed or not', async () => {
    const { kept, run } = setup();
    await run({ ...SPIRITS, areaShape: 'sphere', areaX: 2, areaY: 3, areaFeet: 5 });
    const line = { areaShape: 'line', areaX: 2, areaY: 3, areaFeet: 60, aimX: 9, aimY: 3 };
    await run({ ...SPIRITS, ...line, beyondFeet: 10 });
    expect(kept.map(({ effect }) => effect.reach)).toStrictEqual([
      { area: { shape: 'sphere', x: 2, y: 3, feet: 5 }, beyondFeet: 0 },
      { area: { shape: 'line', x: 2, y: 3, feet: 60, aim: { x: 9, y: 3 } }, beyondFeet: 10 },
    ]);
  });

  test.each([
    ['no type of damage', { ...SPIRITS, damageType: undefined, aroundFeet: 15 }],
    ['nothing to do', { name: 'Luz', when: 'end', aroundFeet: 15 }],
    ['a save against no ability', { ...SPIRITS, dc: 14, aroundFeet: 15 }],
    [
      'a line that runs nowhere',
      { ...SPIRITS, areaShape: 'line', areaX: 2, areaY: 3, areaFeet: 5 },
    ],
    [
      'half of an aim, the row',
      { ...SPIRITS, areaShape: 'cube', areaX: 2, areaY: 3, areaFeet: 5, aimY: 3 },
    ],
    [
      'half of an aim, the column',
      { ...SPIRITS, areaShape: 'cube', areaX: 2, areaY: 3, areaFeet: 5, aimX: 3 },
    ],
  ])('refuses %s, and says what it takes', async (_, args) => {
    const { kept, run } = setup();
    expect(await run(args)).toMatchObject({
      ok: false,
      code: 'invalid_request',
      detail: expect.stringContaining('"damageType"'),
    });
    expect(kept).toStrictEqual([]);
  });

  test('is refused for one that keeps up no spell', async () => {
    const { run } = setup(false);
    expect(await run({ ...SPIRITS, aroundFeet: 15 })).toMatchObject({
      ok: false,
      code: 'not_concentrating',
      detail: expect.stringContaining('cast_spell'),
    });
  });
});
