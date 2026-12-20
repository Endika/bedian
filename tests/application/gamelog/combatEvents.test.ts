import { describe, expect, test } from 'vitest';
import { Mismatch } from '../../../src/application/character/schema';
import { COMBAT_BODIES } from '../../../src/application/gamelog/combatEvents';
import { gameEventFromRow, readRows } from '../../../src/application/gamelog/GameEvent';

const ID = '10000000-0000-4000-8000-000000000001';
const FOE = '10000000-0000-4000-8000-000000000002';
const TWIN = '10000000-0000-4000-8000-000000000003';
const COMBAT = '10000000-0000-4000-8000-000000000004';

const row = (kind: string, body: unknown, over: Record<string, unknown> = {}) => ({
  seq: 7,
  actor_kind: 'ai_gm',
  actor_user_id: null,
  actor_seat_id: null,
  kind,
  visibility: 'all',
  body,
  created_at: '2027-01-01T00:00:00Z',
  ...over,
});

const aria = { token_id: ID, name: 'Aria' };

const FULL = {
  combat: {
    combat_id: COMBAT,
    step: 'turn',
    round: 2,
    who: aria,
    group: 3,
    reason: 'gm',
    twin: TWIN,
  },
  combat_roll: {
    roll_id: 'r1',
    what: 'attack',
    who: aria,
    spec: '1d20+5',
    total: 17,
    natural: 12,
    label: 'Cimitarra',
    target: { token_id: FOE, name: 'Goblin' },
    against: 15,
    outcome: 'hit',
    range: 'melee',
    damage: { roll_id: 'r2', spec: '1d6+2', total: 6, damage_type_id: 'slashing' },
    damage_type_id: 'fire',
    surprised: false,
    group: 2,
    twin: TWIN,
  },
  combat_effect: {
    what: 'damage',
    who: aria,
    by: { token_id: FOE, name: 'Goblin' },
    amount: 6,
    damage_type_id: 'slashing',
    condition_id: 'prone',
    action_id: 'dodge',
    twin: TWIN,
  },
  combat_area: {
    who: aria,
    damage_type_id: 'fire',
    shape: 'cone',
    cells: [3, 4, 12],
    twin: TWIN,
  },
} as const;

const MINIMAL = {
  combat: { combat_id: COMBAT, step: 'start', round: 1 },
  combat_roll: { roll_id: 'r1', what: 'initiative', who: null, spec: '1d20', total: 9 },
  combat_effect: { what: 'down', who: null },
  combat_area: { who: null, shape: 'sphere', cells: [1] },
} as const;

const KINDS = ['combat', 'combat_roll', 'combat_effect', 'combat_area'] as const;

const read = (kind: string, body: unknown) => gameEventFromRow(row(kind, body));

describe('the combat events', () => {
  test('reads a marker with all its keys', () => {
    expect(read('combat', FULL.combat)).toStrictEqual({
      seq: 7,
      actor: { kind: 'ai_gm' },
      visibility: 'all',
      createdAt: '2027-01-01T00:00:00Z',
      content: {
        kind: 'combat',
        combatId: COMBAT,
        step: 'turn',
        round: 2,
        who: { tokenId: ID, name: 'Aria' },
        group: 3,
        reason: 'gm',
        twin: TWIN,
      },
    });
  });

  test('reads a roll with all its keys', () => {
    expect(read('combat_roll', FULL.combat_roll)?.content).toStrictEqual({
      kind: 'combat_roll',
      rollId: 'r1',
      what: 'attack',
      who: { tokenId: ID, name: 'Aria' },
      spec: '1d20+5',
      total: 17,
      natural: 12,
      label: 'Cimitarra',
      target: { tokenId: FOE, name: 'Goblin' },
      against: 15,
      outcome: 'hit',
      range: 'melee',
      damage: { rollId: 'r2', spec: '1d6+2', total: 6, damageTypeId: 'slashing' },
      damageTypeId: 'fire',
      surprised: false,
      group: 2,
      twin: TWIN,
    });
  });

  test('reads an effect with all its keys', () => {
    expect(read('combat_effect', FULL.combat_effect)?.content).toStrictEqual({
      kind: 'combat_effect',
      what: 'damage',
      who: { tokenId: ID, name: 'Aria' },
      by: { tokenId: FOE, name: 'Goblin' },
      amount: 6,
      damageTypeId: 'slashing',
      conditionId: 'prone',
      actionId: 'dodge',
      twin: TWIN,
    });
  });

  test('reads an area with all its keys', () => {
    expect(read('combat_area', FULL.combat_area)?.content).toStrictEqual({
      kind: 'combat_area',
      who: { tokenId: ID, name: 'Aria' },
      damageTypeId: 'fire',
      shape: 'cone',
      cells: [3, 4, 12],
      twin: TWIN,
    });
  });

  test('reads an area that has only the keys that are required', () => {
    expect(read('combat_area', MINIMAL.combat_area)?.content).toStrictEqual({
      kind: 'combat_area',
      who: null,
      shape: 'sphere',
      cells: [1],
    });
  });

  test('reads the type of the damage of an attack that missed', () => {
    const missed = {
      ...MINIMAL.combat_roll,
      what: 'attack',
      outcome: 'miss',
      damage_type_id: 'cold',
    };
    expect(read('combat_roll', missed)?.content).toMatchObject({
      outcome: 'miss',
      damageTypeId: 'cold',
    });
    expect(read('combat_roll', { ...missed, damage_type_id: 4 })).toBeNull();
  });

  test('reads the cells of an area as whole numbers, any number of them, and nothing else', () => {
    const cells = (value: unknown) => read('combat_area', { ...FULL.combat_area, cells: value });
    expect(cells([])?.content).toMatchObject({ cells: [] });
    expect(cells([0, 7])?.content).toMatchObject({ cells: [0, 7] });
    for (const bad of [[1.5], ['1'], [null], [[1]], 'x', 3, null]) expect(cells(bad)).toBeNull();
  });

  test('reads an area of each shape it knows and no other', () => {
    for (const shape of ['sphere', 'cone', 'line', 'cube']) {
      expect(read('combat_area', { ...FULL.combat_area, shape })).not.toBeNull();
    }
    expect(read('combat_area', { ...FULL.combat_area, shape: 'cylinder' })).toBeNull();
  });

  test('reads the bodies that have only the keys that are required, and leaves the rest out', () => {
    expect(read('combat', MINIMAL.combat)?.content).toStrictEqual({
      kind: 'combat',
      combatId: COMBAT,
      step: 'start',
      round: 1,
    });
    expect(read('combat_roll', MINIMAL.combat_roll)?.content).toStrictEqual({
      kind: 'combat_roll',
      rollId: 'r1',
      what: 'initiative',
      who: null,
      spec: '1d20',
      total: 9,
    });
    expect(read('combat_effect', MINIMAL.combat_effect)?.content).toStrictEqual({
      kind: 'combat_effect',
      what: 'down',
      who: null,
    });
  });

  test('reads an unseen creature, as null, wherever one may be named', () => {
    const content = read('combat_roll', { ...FULL.combat_roll, who: null, target: null })?.content;
    expect(content).toMatchObject({ who: null, target: null });
    expect(read('combat_effect', { ...FULL.combat_effect, by: null })?.content).toMatchObject({
      by: null,
    });
    expect(read('combat', { ...FULL.combat, who: null })?.content).toMatchObject({ who: null });
  });

  test.each(KINDS)('keeps who it is from and the visibility of a %s row', (kind) => {
    const event = gameEventFromRow(
      row(kind, MINIMAL[kind], {
        visibility: 'gm',
        actor_kind: 'person',
        actor_user_id: 'u1',
      }),
    );
    expect(event?.visibility).toBe('gm');
    expect(event?.actor).toStrictEqual({ kind: 'person', userId: 'u1' });
  });

  describe.each(KINDS)('a %s body', (kind) => {
    const full = FULL[kind] as Record<string, unknown>;
    const minimal = MINIMAL[kind] as Record<string, unknown>;

    test.each(Object.keys(full))('is not read when %s is not what it should be', (key) => {
      expect(read(kind, { ...full, [key]: {} })).toBeNull();
    });

    test.each(Object.keys(minimal))('is not read without the required %s', (key) => {
      const { [key]: _gone, ...rest } = minimal;
      expect(read(kind, rest)).toBeNull();
    });

    test('is not read with a key it does not know', () => {
      expect(read(kind, { ...minimal, extra: 1 })).toBeNull();
      expect(read(kind, { ...full, extra: 1 })).toBeNull();
    });

    test.each([null, 'x', 4, [], [minimal]])('is not read when it is %j', (body) => {
      expect(read(kind, body)).toBeNull();
    });

    test.each([null, undefined, 'x', 4, []])(
      'is refused as a mismatch by its parser when it is %j',
      (body) => {
        expect(() => (COMBAT_BODIES[kind] as (value: unknown) => unknown)(body)).toThrow(Mismatch);
      },
    );

    test('is skipped by the reader of rows, which still counts its number', () => {
      expect(readRows([row(kind, { ...minimal, extra: 1 })])).toStrictEqual({
        events: [],
        count: 1,
        first: 7,
        last: 7,
      });
    });
  });

  test('does not read a token that is not an id, a nested key it does not know or one that is missing', () => {
    const body = FULL.combat_roll;
    expect(read('combat_roll', { ...body, who: { token_id: 'x', name: 'Aria' } })).toBeNull();
    expect(read('combat_roll', { ...body, who: { token_id: ID } })).toBeNull();
    expect(read('combat_roll', { ...body, who: { name: 'Aria' } })).toBeNull();
    expect(read('combat_roll', { ...body, who: { ...aria, more: 1 } })).toBeNull();
    expect(read('combat_roll', { ...body, twin: 'x' })).toBeNull();
    const damage = body.damage;
    expect(read('combat_roll', { ...body, damage: { ...damage, extra: 1 } })).toBeNull();
    for (const key of Object.keys(damage)) {
      const { [key]: _gone, ...rest } = damage as Record<string, unknown>;
      expect(read('combat_roll', { ...body, damage: rest })).toBeNull();
      expect(read('combat_roll', { ...body, damage: { ...damage, [key]: {} } })).toBeNull();
    }
  });

  test('takes a name of 1 to 80 characters, counted as the database counts them', () => {
    const named = (name: string) => read('combat', { ...FULL.combat, who: { token_id: ID, name } });
    expect(named('A')).not.toBeNull();
    expect(named('😀'.repeat(80))).not.toBeNull();
    expect(named('')).toBeNull();
    expect(named('😀'.repeat(81))).toBeNull();
  });

  test('takes a spec of 1 to 64 characters and a label of 1 to 80', () => {
    const roll = FULL.combat_roll;
    const withSpec = (spec: string) => read('combat_roll', { ...roll, spec });
    expect(withSpec('d'.repeat(64))).not.toBeNull();
    expect(withSpec('d'.repeat(65))).toBeNull();
    expect(withSpec('')).toBeNull();
    const withLabel = (label: string) => read('combat_roll', { ...roll, label });
    expect(withLabel('l'.repeat(80))).not.toBeNull();
    expect(withLabel('l'.repeat(81))).toBeNull();
    expect(withLabel('')).toBeNull();
    const damage = (spec: string) =>
      read('combat_roll', { ...roll, damage: { ...roll.damage, spec } });
    expect(damage('d'.repeat(64))).not.toBeNull();
    expect(damage('d'.repeat(65))).toBeNull();
    expect(damage('')).toBeNull();
  });

  test('takes each step, kind of roll, outcome, range, reason, effect and action it knows, and no other', () => {
    const accepted = (kind: (typeof KINDS)[number], key: string, values: readonly string[]) => {
      for (const value of values) {
        expect(read(kind, { ...FULL[kind], [key]: value })).not.toBeNull();
      }
      expect(read(kind, { ...FULL[kind], [key]: 'other' })).toBeNull();
    };
    accepted('combat', 'step', ['start', 'round', 'turn', 'end']);
    accepted('combat', 'reason', ['gm', 'no_foes']);
    accepted('combat_roll', 'what', ['initiative', 'attack', 'save', 'death_save', 'check']);
    accepted('combat_roll', 'outcome', ['hit', 'miss', 'crit', 'success', 'failure']);
    accepted('combat_roll', 'range', ['melee', 'ranged']);
    accepted('combat_effect', 'what', [
      'damage',
      'heal',
      'down',
      'dying',
      'stable',
      'dead',
      'condition_on',
      'condition_off',
      'action',
    ]);
    accepted('combat_effect', 'action_id', ['dash', 'disengage', 'dodge']);
  });

  test('reads the flag of a surprised roller, whichever way it is', () => {
    const roll = FULL.combat_roll;
    expect(read('combat_roll', { ...roll, surprised: true })?.content).toMatchObject({
      surprised: true,
    });
    expect(read('combat_roll', { ...roll, surprised: 'yes' })).toBeNull();
  });
});
