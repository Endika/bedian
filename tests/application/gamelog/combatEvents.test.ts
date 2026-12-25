import { describe, expect, test } from 'vitest';
import { COMBAT_BODIES } from '../../../src/application/gamelog/combatEvents';
import { gameEventFromRow } from '../../../src/application/gamelog/GameEvent';
import { Mismatch } from '../../../src/domain/shared/schema';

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
    action_id: 'second-wind',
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
});
