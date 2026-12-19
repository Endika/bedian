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
        { ...slot, resources },
        { ...slot, position: 2, resources: null },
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
    });
  });

  test('tolerates what the server says in a later version', () => {
    const read = viewFromJson({
      ...answer([{ ...slot, flavour: 'new', resources: { ...resources, extra: 1 } }]),
      more: true,
    });
    expect(read?.combat?.entries[0]?.resources).toStrictEqual(resources);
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
});
