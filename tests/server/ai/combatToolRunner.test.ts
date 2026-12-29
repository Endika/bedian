import { describe, expect, test } from 'vitest';
import { createCombatTools, REPLAYED_NOTE } from '../../../src/server/ai/combatToolRunner';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import type { ToolContext } from '../../../src/server/ai/toolResult';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const T1 = 'a0000000-0000-4000-8000-000000000001';
const T2 = 'a0000000-0000-4000-8000-000000000002';

const context = (callKey?: string): ToolContext => ({
  userId: 'gm',
  campaignId: CAMPAIGN,
  boardId: 'b1',
  callKey,
});
const call = (name: string, args: ToolCall['args']): ToolCall => ({ id: 'call-1', name, args });

function setup() {
  const combat = createFakeAiCombat();
  const run = createCombatTools(combat, () => 'random-key');
  return { combat, run };
}

describe('attack', () => {
  test('makes the attack of the stat block with the key of the call, and tells what came of it', async () => {
    const { combat, run } = setup();
    combat.answers.act = {
      ok: true,
      round: 2,
      position: 3,
      attack: { total: 17, natural: 12, outcome: 'hit', against: 15, damage: 7, fell: 'down' },
    };
    const result = await run(
      context('step:1:0'),
      call('attack', { tokenId: T1, targetId: T2, entry: 'Garras' }),
    );
    expect(combat.calls).toStrictEqual([
      {
        method: 'act',
        args: [
          CAMPAIGN,
          'step:1:0',
          T1,
          { kind: 'attack', targetId: T2, source: { entry: 'Garras' } },
        ],
      },
    ]);
    expect(result).toStrictEqual({
      id: 'call-1',
      name: 'attack',
      ok: true,
      data: {
        round: 2,
        position: 3,
        total: 17,
        natural: 12,
        outcome: 'hit',
        against: 15,
        damage: 7,
        fell: 'down',
      },
    });
  });

  test('says that a blow that hurt felled nobody', async () => {
    const { combat, run } = setup();
    combat.answers.act = {
      ok: true,
      round: 1,
      position: 1,
      attack: { total: 24, natural: 20, outcome: 'crit', damage: 12 },
    };
    const args = { tokenId: T1, targetId: T2, entry: 'Garras' };
    expect(await run(context('k'), call('attack', args))).toHaveProperty('data.targetFell', false);
  });

  test('reminds of what goes with a critical hit, only while its target stands', async () => {
    const { combat, run } = setup();
    const args = { tokenId: T1, targetId: T2, entry: 'Garras' };
    const strike = async (attack: { outcome: 'hit' | 'crit'; fell?: 'down' }) => {
      combat.answers.act = {
        ok: true,
        round: 1,
        position: 1,
        attack: { total: 24, natural: 20, damage: 12, ...attack },
      };
      return run(context('k'), call('attack', args));
    };
    expect(await strike({ outcome: 'crit' })).toHaveProperty(
      'data.note',
      expect.stringContaining('cast it now with cast_spell'),
    );
    expect(await strike({ outcome: 'crit', fell: 'down' })).not.toHaveProperty('data.note');
    expect(await strike({ outcome: 'hit' })).not.toHaveProperty('data.note');
  });

  test('leaves out what the reply has nothing to say about, and keeps a null result', async () => {
    const { combat, run } = setup();
    combat.answers.act = {
      ok: true,
      round: 1,
      position: 1,
      attack: { total: 3, natural: 1, outcome: null },
    };
    const result = await run(
      context('k'),
      call('attack', { tokenId: T1, targetId: T2, weaponId: 'longsword' }),
    );
    expect(result).toMatchObject({
      ok: true,
      data: { round: 1, position: 1, total: 3, natural: 1, outcome: null },
    });
    expect(Object.keys((result as { data: object }).data)).toStrictEqual([
      'round',
      'position',
      'total',
      'natural',
      'outcome',
    ]);
    expect(combat.calls[0]?.args[3]).toStrictEqual({
      kind: 'attack',
      targetId: T2,
      source: { weaponId: 'longsword' },
    });
  });

  test('makes up an attack that is in no list and says what it spends', async () => {
    const { combat, run } = setup();
    await run(
      context('k'),
      call('attack', {
        tokenId: T1,
        targetId: T2,
        bonus: 6,
        damage: '2d6',
        damageType: 'fire',
        range: 'ranged',
        economy: 'bonus',
      }),
    );
    expect(combat.calls[0]?.args[3]).toStrictEqual({
      kind: 'attack',
      targetId: T2,
      source: { custom: { bonus: 6, damage: '2d6', damageTypeId: 'fire', range: 'ranged' } },
      economy: 'bonus',
    });
  });

  test('says an attack that was made before was, and why one could not be made', async () => {
    const { combat, run } = setup();
    combat.answers.act = { ok: true, round: 1, position: 1, replayed: true };
    expect(
      await run(context('k'), call('attack', { tokenId: T1, targetId: T2, entry: 'x' })),
    ).toMatchObject({
      ok: true,
      data: { replayed: true, note: REPLAYED_NOTE },
    });
    combat.answers.act = { ok: false, error: 'out_of_range' };
    expect(
      await run(context('k'), call('attack', { tokenId: T1, targetId: T2, entry: 'x' })),
    ).toStrictEqual({
      id: 'call-1',
      name: 'attack',
      ok: false,
      code: 'out_of_range',
      data: {},
      detail:
        'the target is further than this attack reaches: use one with enough range, or send together move_token next to it and the attack again. The character of a player moves only if its player said so: if not, ask them',
    });
    combat.answers.act = { ok: false, error: 'no_line_of_sight' };
    expect(
      await run(context('k'), call('attack', { tokenId: T1, targetId: T2, entry: 'x' })),
    ).toMatchObject({
      detail:
        'a wall or a closed door is between them, and it shelters from an area too: send together move_token next to the target and the attack again, or strike at somebody it sees. The character of a player moves only if its player said so: if not, ask them',
    });
    combat.answers.act = { ok: false, error: 'no_combat' };
    expect(
      await run(context('k'), call('attack', { tokenId: T1, targetId: T2, entry: 'x' })),
    ).not.toHaveProperty('detail');
  });

  test('says a spent action is not a spent slot', async () => {
    const { combat, run } = setup();
    combat.answers.act = { ok: false, error: 'nothing_left' };
    expect(
      await run(context('k'), call('attack', { tokenId: T1, targetId: T2, entry: 'x' })),
    ).toMatchObject({
      code: 'nothing_left',
      detail:
        'the action, bonus action or reaction it takes is spent already in this turn: this says nothing of the spell slots',
    });
  });

  test('explains a request that is not valid to the model', async () => {
    const { combat, run } = setup();
    combat.answers.act = { ok: false, error: 'invalid_request' };
    const result = await run(
      context('k'),
      call('attack', { tokenId: T1, targetId: T2, entry: 'x' }),
    );
    expect(result).toMatchObject({
      ok: false,
      code: 'invalid_request',
      detail:
        'the target, the attack, its dice or its condition do not make a valid act: a condition is sent by the id the rules list',
    });
  });

  test('takes a key of its own when the step gave none', async () => {
    const { combat, run } = setup();
    await run(context(), call('attack', { tokenId: T1, targetId: T2, entry: 'x' }));
    expect(combat.calls[0]?.args[1]).toBe('random-key');
  });
});

describe('force_save', () => {
  test('says whom a wall sheltered, and nothing of it when it did nobody', async () => {
    const { combat, run } = setup();
    const said = async (reply: object) => {
      combat.answers.act = { ok: true, round: 1, position: 1, saves: [], ...reply };
      const args = { tokenId: T1, targetIds: [T2], entry: 'Aliento' };
      return (await run(context('k'), call('force_save', args)))?.data;
    };
    expect(await said({ sheltered: [T2] })).toMatchObject({
      shelteredByAWall: JSON.stringify([T2]),
    });
    expect(await said({})).not.toHaveProperty('shelteredByAWall');
  });

  test('asks the targets for the save of an entry of the stat block, and says what each came to', async () => {
    const { combat, run } = setup();
    combat.answers.act = {
      ok: true,
      round: 1,
      position: 1,
      saves: [
        { tokenId: T2, total: 9, natural: 4, outcome: 'failure', damage: 14 },
        { tokenId: T1, total: 3, natural: 2, outcome: 'failure', damage: 14, fell: 'down' },
        { tokenId: T1, total: 19, natural: 18, outcome: 'success' },
      ],
    };
    const result = await run(
      context('k'),
      call('force_save', { tokenId: T1, targetIds: [T2], entry: 'Aliento', economy: 'action' }),
    );
    expect(combat.calls[0]?.args[3]).toStrictEqual({
      kind: 'save',
      targetIds: [T2],
      source: { entry: 'Aliento' },
      economy: 'action',
    });
    expect(result).toMatchObject({ ok: true, data: { round: 1, position: 1 } });
    expect(
      JSON.parse(String((result as unknown as { data: { saves: string } }).data.saves)),
    ).toStrictEqual([
      { tokenId: T2, total: 9, natural: 4, outcome: 'failure', damage: 14, targetFell: false },
      { tokenId: T1, total: 3, natural: 2, outcome: 'failure', damage: 14, fell: 'down' },
      { tokenId: T1, total: 19, natural: 18, outcome: 'success' },
    ]);
  });

  test('says what a spell did when the act was one', async () => {
    const { combat, run } = setup();
    const cast = { spellId: 'fireball', level: 3, saves: [] };
    combat.answers.act = { ok: true, round: 1, position: 1, cast };
    const result = await run(context('k'), call('attack', { tokenId: T1, targetId: T2 }));
    expect(result).toMatchObject({ data: { cast: JSON.stringify(cast) } });
  });

  test('says of each one a spell hurt whether it still stands', async () => {
    const { combat, run } = setup();
    const roll = { total: 9, natural: 4, outcome: 'failure', damage: 14 } as const;
    const saves = [
      { ...roll, tokenId: T1 },
      { ...roll, tokenId: T2, fell: 'down' as const },
    ];
    const attacks = [{ targetId: T1, total: 19, natural: 12, outcome: 'hit', damage: 6 } as const];
    const cast = { spellId: 'ray-of-sickness', saves, attacks };
    combat.answers.act = { ok: true, round: 1, position: 1, cast };
    const result = await run(context('k'), call('attack', { tokenId: T1, targetId: T2 }));
    expect(JSON.parse(String(result?.data.cast))).toStrictEqual({
      spellId: 'ray-of-sickness',
      saves: [{ ...saves[0], targetFell: false }, saves[1]],
      attacks: [{ ...attacks[0], targetFell: false }],
    });
    const noteOf = async (told: object) => {
      combat.answers.act = { ok: true, round: 1, position: 1, cast: { ...cast, ...told } };
      return String(
        (await run(context('k'), call('attack', { tokenId: T1, targetId: T2 })))?.data.note,
      );
    };
    const stillUp = 'Who has "targetFell" false is still up and fighting';
    expect(await noteOf({ saves: [saves[1]] })).toContain(stillUp);
    expect(await noteOf({ attacks: undefined })).toContain(stillUp);
    expect(await noteOf({ saves: [saves[1]], attacks: undefined })).toBe(
      'the slot, the action and the hit points are written already: narrate it, and send no other call for them',
    );
  });

  test('makes up an effect, with what a failure brings', async () => {
    const { combat, run } = setup();
    await run(
      context('k'),
      call('force_save', {
        tokenId: T1,
        targetIds: [T2],
        abilityId: 'dex',
        dc: 14,
        damage: '8d6',
        damageType: 'fire',
        halfOnSuccess: true,
        conditionId: 'prone',
      }),
    );
    expect(combat.calls[0]?.args[3]).toStrictEqual({
      kind: 'save',
      targetIds: [T2],
      source: {
        custom: {
          abilityId: 'dex',
          dc: 14,
          damage: '8d6',
          halfOnSuccess: true,
          conditionId: 'prone',
          damageTypeId: 'fire',
        },
      },
    });
  });

  test('makes up an effect with nothing but its ability and its difficulty', async () => {
    const { combat, run } = setup();
    await run(
      context('k'),
      call('force_save', { tokenId: T1, targetIds: [T2], abilityId: 'wis', dc: 12 }),
    );
    expect(combat.calls[0]?.args[3]).toStrictEqual({
      kind: 'save',
      targetIds: [T2],
      source: { custom: { abilityId: 'wis', dc: 12 } },
    });
  });

  test('passes on the area that is asked for, with a sphere alone and a cone with the cell it runs towards', async () => {
    const { combat, run } = setup();
    const entry = { tokenId: T1, targetIds: [T2], entry: 'Aliento' };
    await run(
      context('k'),
      call('force_save', { ...entry, areaShape: 'sphere', areaX: 4, areaY: 5, areaFeet: 20 }),
    );
    expect(combat.calls[0]?.args[3]).toMatchObject({
      source: { entry: 'Aliento' },
      area: { shape: 'sphere', x: 4, y: 5, feet: 20 },
    });
    expect(combat.calls[0]?.args[3]).not.toHaveProperty('area.aim');
    await run(
      context('k2'),
      call('force_save', {
        ...entry,
        areaShape: 'cone',
        areaX: 4,
        areaY: 5,
        areaFeet: 15,
        aimX: 8,
        aimY: 5,
      }),
    );
    expect(combat.calls[1]?.args[3]).toMatchObject({
      area: { shape: 'cone', x: 4, y: 5, feet: 15, aim: { x: 8, y: 5 } },
    });
  });

  test('leaves what the area lacks to the act to refuse, and sends none when none is mentioned', async () => {
    const { combat, run } = setup();
    await run(
      context('k'),
      call('force_save', { tokenId: T1, targetIds: [T2], entry: 'A', areaX: 1 }),
    );
    expect(combat.calls[0]?.args[3]).toMatchObject({ area: { x: 1 } });
    await run(
      context('k2'),
      call('force_save', { tokenId: T1, targetIds: [T2], entry: 'A', aimY: 1 }),
    );
    expect(combat.calls[1]?.args[3]).toMatchObject({ area: { aim: { y: 1 } } });
    await run(
      context('k3'),
      call('force_save', { tokenId: T1, targetIds: [T2], entry: 'A', aimX: 2 }),
    );
    expect(combat.calls[2]?.args[3]).toMatchObject({ area: { aim: { x: 2 } } });
    await run(context('k4'), call('force_save', { tokenId: T1, targetIds: [T2], entry: 'A' }));
    expect(combat.calls[3]?.args[3]).not.toHaveProperty('area');
  });

  test.each(['abilityId'])('refuses an entry sent with %s, and asks for nothing', async (extra) => {
    const { combat, run } = setup();
    const result = await run(
      context('k'),
      call('force_save', { tokenId: T1, targetIds: [T2], entry: 'Aliento', [extra]: 1 }),
    );
    expect(result).toMatchObject({
      ok: false,
      code: 'entry_takes_no_extras',
      detail: 'send "entry" alone, or the effect made up with "abilityId" and "dc"',
    });
    expect(combat.calls).toStrictEqual([]);
  });
});

describe('take_action', () => {
  test('takes the action, spending what it is told to', async () => {
    const { combat, run } = setup();
    combat.answers.act = { ok: true, round: 1, position: 2 };
    expect(
      await run(context('k'), call('take_action', { tokenId: T1, action: 'dash' })),
    ).toStrictEqual({
      id: 'call-1',
      name: 'take_action',
      ok: true,
      data: { round: 1, position: 2 },
    });
    await run(
      context('k'),
      call('take_action', { tokenId: T1, action: 'stand', economy: 'bonus' }),
    );
    const hands = { action: 'lay-on-hands', targetId: T2, amount: 3 };
    await run(context('k'), call('take_action', { tokenId: T1, ...hands }));
    expect(combat.calls.map(({ args }) => args[3])).toStrictEqual([
      { kind: 'action', action: 'dash' },
      { kind: 'action', action: 'stand', economy: 'bonus' },
      { kind: 'action', ...hands },
    ]);
  });

  test('says whether whom it grapples is held', async () => {
    const { combat, run } = setup();
    combat.answers.act = { ok: true, round: 1, position: 2, works: true };
    const hold = { tokenId: T1, action: 'grapple', targetId: T2 };
    expect(await run(context('k'), call('take_action', hold))).toMatchObject({
      ok: true,
      data: { works: true },
    });
  });

  test('says what the trap did onto which it pushes somebody', async () => {
    const { combat, run } = setup();
    combat.answers.act = {
      ok: true,
      round: 1,
      position: 2,
      works: true,
      moved: true,
      trap: { name: 'Losa', harm: { saves: '[]' } },
    };
    const push = { tokenId: T1, action: 'push', targetId: T2 };
    const data = (await run(context('k'), call('take_action', push)))?.data;
    expect(data).toMatchObject({ moved: true, trapWentOff: 'Losa', trapDid: '[]' });
    expect(data).not.toHaveProperty('trap');
  });

  test('says how somebody went down a chasm, and whether it is still up', async () => {
    const { combat, run } = setup();
    const told = async (fell?: 'down') => {
      const save = { tokenId: T2, total: null, natural: null, outcome: 'failure' as const };
      const fall = { ...save, feet: 30, damage: 11, ...(fell && { fell }) };
      combat.answers.act = { ok: true, round: 1, position: 2, works: true, moved: true, fall };
      const push = { tokenId: T1, action: 'push', targetId: T2 };
      return (await run(context('k'), call('take_action', push)))?.data;
    };
    const up = await told();
    expect(up).toMatchObject({ moved: true, fellFeet: 30, damage: 11, targetFell: false });
    expect(up?.fallNote).toContain('its damage is rolled and written already');
    expect(up).not.toHaveProperty('fell');
    expect(up).not.toHaveProperty('fall');
    const down = await told('down');
    expect(down).toMatchObject({ fellFeet: 30, fell: 'down' });
    expect(down).not.toHaveProperty('targetFell');
  });

  test('says of a creature with no hands in its list how it holds somebody, and only then', async () => {
    const { combat, run } = setup();
    combat.answers.act = { ok: false, error: 'unknown_attack' };
    const why = async (action: string) => {
      const reply = await run(context('k'), call('take_action', { tokenId: T1, action }));
      return reply && 'detail' in reply ? reply.detail : undefined;
    };
    const hands =
      'only a character does that with its bare hands: a creature uses an action of its stat block, or force_save with "abilityId", "dc" and "conditionId"';
    expect(await why('grapple')).toBe(hands);
    expect(await why('knock-down')).toBe(hands);
    expect(await why('push')).toBe(hands);
    expect(await why('bonus-strike')).toBeUndefined();
  });
});

describe('heal_with_feature', () => {
  test('mends with it out of the turns', async () => {
    const { combat, run } = setup();
    combat.answers.effect = { ok: true, result: { poolLeft: 10 } };
    const aim = { targetId: T2, amount: 5 };
    const args = { tokenId: T1, action: 'lay-on-hands', ...aim };
    expect(await run(context('k'), call('heal_with_feature', args))).toMatchObject({
      ok: true,
      data: { poolLeft: 10 },
    });
    expect(combat.calls).toStrictEqual([
      {
        method: 'effect',
        args: [CAMPAIGN, 'k', { kind: 'feature', tokenId: T1, featureId: 'lay-on-hands', ...aim }],
      },
    ]);
  });

  test.each([
    ['no_uses_left', 'nothing is left of that feature until a rest'],
    ['not_poisoned', 'is not poisoned'],
    ['combat_running', 'send take_action in the turn'],
  ] as const)('says why nothing was mended: %s', async (error, why) => {
    const { combat, run } = setup();
    combat.answers.effect = { ok: false, error };
    const cure = { tokenId: T1, action: 'cure-poison' };
    expect(await run(context('k'), call('heal_with_feature', cure))).toMatchObject({
      code: error,
      detail: expect.stringContaining(why),
    });
  });
});

describe('what happens to creatures', () => {
  const asked = (combat: ReturnType<typeof setup>['combat']) => combat.calls[0]?.args.slice(1);

  test('apply_damage, with or without a type', async () => {
    const { combat, run } = setup();
    combat.answers.effect = { ok: true, result: { hitPoints: 4, fell: 'down' } };
    expect(
      await run(context('k'), call('apply_damage', { tokenId: T1, amount: 3, damageType: 'fire' })),
    ).toStrictEqual({
      id: 'call-1',
      name: 'apply_damage',
      ok: true,
      data: { hitPoints: 4, fell: 'down' },
    });
    await run(context('k'), call('apply_damage', { tokenId: T1, amount: 3 }));
    expect(combat.calls.map(({ args }) => args[2])).toStrictEqual([
      { kind: 'damage', tokenId: T1, amount: 3, damageTypeId: 'fire' },
      { kind: 'damage', tokenId: T1, amount: 3, damageTypeId: null },
    ]);
  });

  test('heal, set_condition and stabilize', async () => {
    const { combat, run } = setup();
    combat.answers.effect = { ok: true, result: {} };
    await run(context('k'), call('heal', { tokenId: T1, amount: 5 }));
    await run(
      context('k'),
      call('set_condition', { tokenId: T1, conditionId: 'prone', on: false }),
    );
    await run(context('k'), call('stabilize', { tokenId: T1 }));
    expect(combat.calls.map(({ args }) => args[2])).toStrictEqual([
      { kind: 'heal', tokenId: T1, amount: 5 },
      { kind: 'condition', tokenId: T1, conditionId: 'prone', on: false },
      { kind: 'stabilize', tokenId: T1 },
    ]);
  });

  test('creature_roll is secret only when it is asked to be', async () => {
    const { combat, run } = setup();
    const roll = { tokenId: T1, dice: '1d20+3', reason: 'Sigilo' };
    await run(context('k'), call('creature_roll', roll));
    await run(context('k'), call('creature_roll', { ...roll, visibility: 'public' }));
    await run(context('k'), call('creature_roll', { ...roll, visibility: 'gm' }));
    expect(combat.calls.map(({ args }) => (args[2] as { secret: boolean }).secret)).toStrictEqual([
      false,
      false,
      true,
    ]);
    expect(asked(combat)?.[1]).toStrictEqual({
      kind: 'check',
      tokenId: T1,
      dice: '1d20+3',
      reason: 'Sigilo',
      secret: false,
    });
  });

  test('says that it was done before, and why it could not be done', async () => {
    const { combat, run } = setup();
    combat.answers.effect = { ok: true, result: {}, replayed: true };
    expect(await run(context('k'), call('stabilize', { tokenId: T1 }))).toMatchObject({
      ok: true,
      data: { replayed: true, note: REPLAYED_NOTE },
    });
    combat.answers.effect = { ok: false, error: 'not_dying' };
    expect(await run(context('k'), call('stabilize', { tokenId: T1 }))).toStrictEqual({
      id: 'call-1',
      name: 'stabilize',
      ok: false,
      code: 'not_dying',
      data: {},
    });
    combat.answers.effect = { ok: false, error: 'unknown_condition' };
    const put = call('set_condition', { tokenId: T1, conditionId: 'Inconsciente', on: true });
    expect(await run(context('k'), put)).toHaveProperty(
      'detail',
      'send the id of the condition, in English and lowercase, such as "prone". Who drops to 0 hit points is unconscious already: put nothing on it',
    );
  });
});

describe('start_combat and end_combat', () => {
  test('begins a combat, with those that are surprised', async () => {
    const { combat, run } = setup();
    combat.answers.start = { ok: true, combatId: 'cb1' };
    expect(await run(context('k'), call('start_combat', { tokenIds: [T1, T2] }))).toStrictEqual({
      id: 'call-1',
      name: 'start_combat',
      ok: true,
      data: { combatId: 'cb1' },
    });
    await run(context('k'), call('start_combat', { tokenIds: [T1, T2], surprised: [T2] }));
    expect(combat.calls.map(({ args }) => args)).toStrictEqual([
      [CAMPAIGN, 'k', { tokenIds: [T1, T2] }],
      [CAMPAIGN, 'k', { tokenIds: [T1, T2], surprised: [T2] }],
    ]);
  });

  test('says which foes in sight joined it without being named, and who stayed out', async () => {
    const { combat, run } = setup();
    combat.answers.start = { ok: true, combatId: 'cb1', alsoIn: [T1, T2], fallen: [T2, T1] };
    const result = await run(context('k'), call('start_combat', { tokenIds: [T1] }));
    expect(result).toMatchObject({
      data: { combatId: 'cb1', alsoIn: `${T1}, ${T2}`, fallen: `${T2}, ${T1}` },
    });
  });

  test('ends the combat', async () => {
    const { combat, run } = setup();
    combat.answers.end = { ok: true, ended: true };
    expect(await run(context('k'), call('end_combat', {}))).toStrictEqual({
      id: 'call-1',
      name: 'end_combat',
      ok: true,
      data: { ended: true },
    });
    combat.answers.end = { ok: false, error: 'campaign_not_found' };
    expect(await run(context('k'), call('end_combat', {}))).toMatchObject({
      ok: false,
      code: 'campaign_not_found',
    });
  });
});

describe('other tools', () => {
  test('are not its business', async () => {
    const { combat, run } = setup();
    expect(await run(context('k'), call('move_token', { tokenId: T1 }))).toBeNull();
    expect(combat.calls).toStrictEqual([]);
  });
});
