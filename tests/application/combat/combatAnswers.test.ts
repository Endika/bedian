import { describe, expect, test } from 'vitest';
import {
  actedFromJson,
  endedFromJson,
  standingFromJson,
  startedFromJson,
  viewFromJson,
} from '../../../src/application/combat/combatAnswers';

const slot = {
  position: 1,
  initiative: 17,
  current: true,
  label: 'Aria',
  side: 'party',
  tokenIds: ['t1'],
  count: 1,
  mine: true,
  controller: 'player',
};

const resources = {
  movementFeet: 30,
  movementLeftFeet: 20,
  action: true,
  bonus: false,
  reaction: true,
  attacksLeft: 2,
};

/** What the client holds of the resources above: a server that does not tell whether the reaction is kept says it is not. */
const told = { ...resources, holdReaction: false, threats: [] };

const answer = (entries: unknown[]) => ({ combat: { id: 'c1', version: 3, round: 2, entries } });

describe('the view of a combat', () => {
  test('is none when the server says there is no combat', () => {
    expect(viewFromJson({ combat: null })).toStrictEqual({ combat: null });
  });

  test('reads the order, with the resources only where they come', () => {
    const read = viewFromJson(
      answer([
        { ...slot, resources },
        { ...slot, position: 2 },
      ]),
    );
    expect(read?.combat).toStrictEqual({
      id: 'c1',
      version: 3,
      round: 2,
      entries: [
        { ...slot, resources: told, creatures: null },
        { ...slot, position: 2, resources: null, creatures: null },
      ],
    });
  });

  test.each(['gm', 'player', 'companion', null])('reads a slot played by %s', (controller) => {
    const read = viewFromJson(answer([{ ...slot, controller }]));
    expect(read?.combat?.entries[0]?.controller).toBe(controller);
  });

  test('reads a slot the viewer does not see', () => {
    const unseen = { ...slot, initiative: null, label: null, side: null, tokenIds: [], count: 0 };
    expect(viewFromJson(answer([unseen]))?.combat?.entries[0]).toStrictEqual({
      ...unseen,
      resources: null,
      creatures: null,
    });
  });

  test('reads what each creature of a slot has left, when the server tells it', () => {
    const spent = { ...resources, action: false };
    const read = viewFromJson(
      answer([
        {
          ...slot,
          resources: spent,
          creatures: [
            { tokenId: 't1', resources: spent, extra: 1 },
            { tokenId: 't2', resources },
          ],
        },
      ]),
    );
    expect(read?.combat?.entries[0]?.creatures).toStrictEqual([
      { tokenId: 't1', resources: { ...spent, holdReaction: false, threats: [] } },
      { tokenId: 't2', resources: told },
    ]);
  });

  test.each([
    ['absent', undefined],
    ['null', null],
    ['not a list', 'x'],
    ['with a creature that is not one', [{ tokenId: 't1' }]],
  ])('reads creatures that are %s as not told, and keeps the slot', (_name, creatures) => {
    const read = viewFromJson(answer([{ ...slot, resources, creatures }]));
    expect(read?.combat?.entries[0]).toMatchObject({ resources: told, creatures: null });
  });

  test.each([
    [true, true],
    [false, false],
    [undefined, false],
  ])('reads a reaction kept as %s as %s', (kept, expected) => {
    const read = viewFromJson(
      answer([{ ...slot, resources: { ...resources, holdReaction: kept } }]),
    );
    expect(read?.combat?.entries[0]?.resources?.holdReaction).toBe(expected);
  });

  test('reads who would attack a creature that walked away, and none when it is not said', () => {
    const threats = [{ tokenId: 'g', reachFeet: 5 }];
    const read = viewFromJson(
      answer([
        {
          ...slot,
          resources: { ...resources, threats: [...threats, { tokenId: 'o', reachFeet: 10, x: 1 }] },
        },
      ]),
    );
    expect(read?.combat?.entries[0]?.resources?.threats).toStrictEqual([
      ...threats,
      { tokenId: 'o', reachFeet: 10 },
    ]);
    expect(
      viewFromJson(answer([{ ...slot, resources: { ...resources, threats: [{ tokenId: 'g' }] } }])),
    ).toBeNull();
  });

  test('refuses a reaction kept that is not a boolean', () => {
    expect(
      viewFromJson(answer([{ ...slot, resources: { ...resources, holdReaction: 1 } }])),
    ).toBeNull();
  });

  test('tolerates what the server says in a later version', () => {
    const read = viewFromJson({
      ...answer([{ ...slot, flavour: 'new', resources: { ...resources, extra: 1 } }]),
      more: true,
    });
    expect(read?.combat?.entries[0]?.resources).toStrictEqual(told);
  });

  test.each([
    ['not an object', 'combat'],
    ['no combat key', {}],
    ['a number for the round', { combat: { id: 'c', version: 1, round: 'x', entries: [] } }],
    ['entries that are not a list', { combat: { id: 'c', version: 1, round: 1, entries: {} } }],
    ['a side nobody knows', answer([{ ...slot, side: 'wizard' }])],
    ['a slot played by nobody it knows', answer([{ ...slot, controller: 'x' }])],
    ['a slot with a missing field', answer([{ ...slot, mine: undefined }])],
    ['resources that are not an object', answer([{ ...slot, resources: 3 }])],
    ['resources missing a field', answer([{ ...slot, resources: { ...resources, action: 1 } }])],
    ['a slot that is not an object', answer(['x'])],
  ])('is nothing for %s', (_name, raw) => {
    expect(viewFromJson(raw)).toBeNull();
  });
});

describe('where a combat stands', () => {
  test('is the turn that follows, or the end', () => {
    expect(standingFromJson({ ended: false, round: 2, position: 3 })).toStrictEqual({
      ended: false,
      round: 2,
      position: 3,
    });
    expect(standingFromJson({ ended: true })).toStrictEqual({ ended: true });
  });

  test('is nothing when the turn is missing', () => {
    expect(standingFromJson({ ended: false, round: 2 })).toBeNull();
    expect(standingFromJson({ round: 2, position: 1 })).toBeNull();
    expect(standingFromJson(null)).toBeNull();
  });

  test('a start carries the id of the combat as well', () => {
    expect(startedFromJson({ combatId: 'k', ended: false, round: 1, position: 1 })).toStrictEqual({
      combatId: 'k',
      ended: false,
      round: 1,
      position: 1,
    });
    expect(startedFromJson({ ended: true })).toBeNull();
    expect(startedFromJson({ combatId: 'k', ended: true })).toStrictEqual({
      combatId: 'k',
      ended: true,
    });
  });

  test('an end says whether there was a combat to end', () => {
    expect(endedFromJson({ ended: true })).toBe(true);
    expect(endedFromJson({ ended: false })).toBe(false);
    expect(endedFromJson({ ended: 'si' })).toBeNull();
  });
});

describe('the answer of an act', () => {
  test('is the turn the combat is on, and what else the server says is left out', () => {
    expect(actedFromJson({ round: 2, position: 3, replayed: true, extra: 1 })).toStrictEqual({
      round: 2,
      position: 3,
      attack: null,
      saves: [],
    });
  });

  test.each([
    { round: 2 },
    { position: 3 },
    { round: '2', position: 3 },
    { round: 2, position: 1.5 },
    null,
  ])('is nothing for %j', (raw) => {
    expect(actedFromJson(raw)).toBeNull();
  });

  const swing = { total: 17, natural: 12, outcome: 'hit', against: 15, damage: 6, fell: 'down' };

  test('tells what an attack came to', () => {
    expect(actedFromJson({ round: 2, position: 3, attack: swing })?.attack).toStrictEqual({
      total: 17,
      natural: 12,
      outcome: 'hit',
      against: 15,
      damage: 6,
      fell: 'down',
    });
  });

  test('reads what an attack leaves out as none', () => {
    const bare = { total: 9, natural: 4, outcome: 'miss' };
    expect(actedFromJson({ round: 2, position: 3, attack: bare })?.attack).toStrictEqual({
      total: 9,
      natural: 4,
      outcome: 'miss',
      against: null,
      damage: null,
      fell: null,
    });
  });

  test.each(['hit', 'miss', 'crit', null])('reads the outcome %s', (outcome) => {
    const read = actedFromJson({ round: 1, position: 1, attack: { ...swing, outcome } });
    expect(read?.attack?.outcome).toBe(outcome);
  });

  test.each(['down', 'dying', 'dead'])('reads a fall: %s', (fell) => {
    const read = actedFromJson({ round: 1, position: 1, attack: { ...swing, fell } });
    expect(read?.attack?.fell).toBe(fell);
  });

  test('does not lose a done act because of a fall it does not know', () => {
    const read = actedFromJson({ round: 1, position: 1, attack: { ...swing, fell: 'fled' } });
    expect(read?.attack).toStrictEqual({ ...swing, fell: null });
  });

  test.each([
    { ...swing, total: 'x' },
    { ...swing, natural: undefined },
    { ...swing, outcome: 'maybe' },
    { ...swing, against: 'x' },
    { ...swing, damage: 1.5 },
    'attack',
  ])('does not lose a done act because its attack is unreadable: %j', (attack) => {
    expect(actedFromJson({ round: 2, position: 3, attack })).toStrictEqual({
      round: 2,
      position: 3,
      attack: null,
      saves: [],
    });
  });
});

describe('the saving throws of an act', () => {
  const base = { round: 2, position: 3 };
  const failed = {
    tokenId: 't1',
    total: 8,
    natural: 5,
    outcome: 'failure',
    damage: 7,
    fell: 'dead',
  };

  test('tell how each creature did', () => {
    expect(actedFromJson({ ...base, saves: [failed] })?.saves).toStrictEqual([
      { tokenId: 't1', total: 8, natural: 5, outcome: 'failure', damage: 7, fell: 'dead' },
    ]);
  });

  test('read what a save leaves out as none', () => {
    expect(
      actedFromJson({ ...base, saves: [{ tokenId: 't1', outcome: 'success' }] })?.saves,
    ).toStrictEqual([
      { tokenId: 't1', total: null, natural: null, outcome: 'success', damage: null, fell: null },
    ]);
    expect(
      actedFromJson({ ...base, saves: [{ ...failed, total: null, natural: null, damage: null }] })
        ?.saves,
    ).toStrictEqual([
      { tokenId: 't1', total: null, natural: null, outcome: 'failure', damage: null, fell: 'dead' },
    ]);
  });

  test('are none when the server says none, or says them in a way that is not read', () => {
    expect(actedFromJson(base)?.saves).toStrictEqual([]);
    expect(actedFromJson({ ...base, saves: null })?.saves).toStrictEqual([]);
    for (const saves of [
      'x',
      [{ ...failed, outcome: 'maybe' }],
      [{ outcome: 'failure' }],
      [failed, 3],
    ]) {
      expect(actedFromJson({ ...base, saves })).toStrictEqual({
        ...base,
        attack: null,
        saves: [],
      });
    }
  });

  test('do not lose a done act because of a fall they do not know', () => {
    expect(
      actedFromJson({ ...base, saves: [{ ...failed, fell: 'fled' }] })?.saves[0]?.fell,
    ).toBeNull();
  });
});
