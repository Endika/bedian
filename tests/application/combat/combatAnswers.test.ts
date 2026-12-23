import { describe, expect, test } from 'vitest';
import {
  actedFromJson,
  endedFromJson,
  heldFromJson,
  standingFromJson,
  startedFromJson,
  viewFromJson,
} from '../../../src/application/combat/combatAnswers';
import { tolerated } from '../../domain/shared/tolerated';

const resources = {
  movementFeet: 30,
  movementLeftFeet: 20,
  action: true,
  bonus: false,
  reaction: true,
  holdReaction: true,
  threats: [{ tokenId: 'g', reachFeet: 5 }],
  attacksLeft: 2,
};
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
  resources,
  creatures: [{ tokenId: 't1', resources }],
};
const combat = { id: 'c1', version: 3, round: 2, entries: [slot] };
const seen = (over: object) =>
  viewFromJson({ combat: { ...combat, entries: [{ ...slot, ...over }] } })?.combat?.entries[0];

describe('the view of a combat', () => {
  test('is read whole, or none when there is no combat', () => {
    expect(viewFromJson({ combat: { ...combat, more: 1 }, more: 1 })).toStrictEqual({ combat });
    expect(viewFromJson({ combat: null })).toStrictEqual({ combat: null });
  });

  test('only lacks what is not told, and creatures that cannot be read are not told', () => {
    const view = (raw: unknown) => viewFromJson({ combat: raw });
    const lax = tolerated(view, combat);
    expect(lax.filter((path) => !path.startsWith('entries.0.creatures'))).toStrictEqual([
      'entries.0.resources?',
      'entries.0.resources.holdReaction?',
      'entries.0.resources.threats?',
    ]);
    for (const creatures of [undefined, null, 'x', [{ tokenId: 't1' }]]) {
      expect(seen({ creatures })).toStrictEqual({ ...slot, creatures: null });
    }
    const { holdReaction: _held, threats: _threats, ...older } = resources;
    expect(seen({ resources: older })?.resources).toStrictEqual({
      ...resources,
      holdReaction: false,
      threats: [],
    });
    expect(seen({ resources: undefined })?.resources).toBeNull();
  });

  test('takes a slot nobody sees, and whoever plays it', () => {
    const unseen = { initiative: null, label: null, side: null, controller: null };
    expect(seen(unseen)).toStrictEqual({ ...slot, ...unseen });
    for (const controller of ['gm', 'companion']) {
      expect(seen({ controller })?.controller).toBe(controller);
    }
  });
});

describe('where a combat stands', () => {
  const turn = { ended: false, round: 2, position: 1 };

  test('is a turn of a round, or that it is over', () => {
    expect(standingFromJson({ ...turn, x: 1 })).toStrictEqual(turn);
    expect(standingFromJson({ ended: true, round: 2 })).toStrictEqual({ ended: true });
    expect(tolerated(standingFromJson, turn)).toStrictEqual([]);
    const started = { ...turn, combatId: 'c1' };
    expect(startedFromJson({ ...started, x: 1 })).toStrictEqual(started);
    expect(tolerated(startedFromJson, started)).toStrictEqual([]);
  });

  test('after ending it, or keeping a reaction, is only that it is done', () => {
    expect([endedFromJson({ ended: true }), endedFromJson({ ended: false })]).toStrictEqual([
      true,
      false,
    ]);
    expect(tolerated(endedFromJson, { ended: true })).toStrictEqual([]);
    expect([heldFromJson({}), heldFromJson(null)]).toStrictEqual([true, null]);
  });
});

describe('what an act did', () => {
  const attack = { total: 19, natural: 14, outcome: 'hit', against: 15, damage: 7, fell: 'dying' };
  const save = { tokenId: 't', total: 9, natural: 8, outcome: 'failure', damage: 5, fell: 'down' };
  const acted = { round: 2, position: 1, attack, saves: [save] };

  test('is read whole, and once done it is never a failure for what it says of its rolls', () => {
    expect(actedFromJson({ ...acted, x: 1 })).toStrictEqual(acted);
    const strict = ['round', 'position'];
    expect(tolerated(actedFromJson, { round: 2, position: 1 })).toStrictEqual([]);
    const lax = tolerated(actedFromJson, acted);
    expect(lax.filter((path) => strict.includes(path.replace('?', '')))).toStrictEqual([]);
    expect(actedFromJson({ round: 2, position: 1 })).toStrictEqual({
      round: 2,
      position: 1,
      attack: null,
      saves: [],
    });
  });

  test('has no roll that cannot be read, but keeps one that only lacks what may be hidden', () => {
    const attacked = (raw: unknown) => actedFromJson({ ...acted, attack: raw })?.attack ?? null;
    const hidden = ['against?', 'damage?', 'fell', 'fell?'];
    expect(tolerated(attacked, attack)).toStrictEqual(hidden);
    const unseen = { ...attack, outcome: null, against: null, damage: null, fell: null };
    expect(attacked({ total: 19, natural: 14, outcome: null })).toStrictEqual(unseen);
    expect(attacked({ ...attack, fell: 'asleep' })).toStrictEqual({ ...attack, fell: null });

    const saved = (raw: unknown) => actedFromJson({ ...acted, saves: [raw] })?.saves[0] ?? null;
    expect(tolerated(saved, save)).toStrictEqual([
      'total?',
      'natural?',
      'damage?',
      'fell',
      'fell?',
    ]);
    expect(saved({ tokenId: 't', outcome: 'success' })).toStrictEqual({
      tokenId: 't',
      total: null,
      natural: null,
      outcome: 'success',
      damage: null,
      fell: null,
    });
    for (const outcome of ['miss', 'crit']) expect(attacked({ ...attack, outcome })).not.toBeNull();
    expect(attacked({ ...attack, fell: 'dead' })).toMatchObject({ fell: 'dead' });
  });
});
