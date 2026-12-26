import { expect, test } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import type { ClassFeature } from '../../../../src/domain/character/ClassFeatures';
import {
  speciesFeatures,
  turnFeatures,
} from '../../../../src/domain/mechanics/srd/speciesFeatures';
import { full } from '../../../application/ai/contextFixtures';
import { classLevels, makeCharacter } from '../../character/characterFixtures';

const of = (speciesId: string, level = 1, speciesChoices: Character['speciesChoices'] = {}) =>
  makeCharacter({ speciesId, speciesChoices, classes: [classLevels('rogue', level)] });
const features = (...asked: Parameters<typeof of>) => speciesFeatures(of(...asked), full, 2);
const counts = (found: readonly ClassFeature[]) =>
  found.map(({ id, economy, counter }) => [
    id,
    economy,
    counter?.id,
    counter?.max,
    counter?.onShortRest,
  ]);
const red = { 'draconic-ancestry': 'draconic-ancestor-red' };
const giant = (option: string) => ({ 'giant-ancestry': `giant-ancestry-${option}` });

test('a dragonborn breathes in two shapes out of the same uses, with the damage of its ancestry', () => {
  const [cone, line, ...more] = features('dragonborn', 1, red);
  expect(more).toStrictEqual([]);
  const breath = { dc: 12, dice: '1d10', damageTypeId: 'fire' };
  const counter = { id: 'breath-weapon', max: 2, onShortRest: 0 };
  expect(cone).toStrictEqual({
    id: 'breath-cone',
    economy: 'action',
    counter,
    breath: { ...breath, shape: 'cone', feet: 15 },
  });
  expect(line).toStrictEqual({
    id: 'breath-line',
    economy: 'action',
    counter,
    breath: { ...breath, shape: 'line', feet: 30 },
  });
  expect(features('dragonborn')).toStrictEqual([]);
});

test.each([
  [4, '1d10', 12],
  [5, '2d10', 13],
  [10, '2d10', 14],
  [11, '3d10', 14],
  [16, '3d10', 15],
  [17, '4d10', 16],
])('the breath of a dragonborn of level %i is %s against %i', (level, dice, dc) => {
  expect(features('dragonborn', level, red)[0]?.breath).toMatchObject({ dice, dc });
});

test('a dragonborn flies and a goliath grows from level 5, once', () => {
  expect(counts(features('dragonborn', 4))).toStrictEqual([]);
  expect(counts(features('dragonborn', 5))).toStrictEqual([
    ['draconic-flight', 'bonus', 'draconic-flight', 1, 0],
  ]);
  expect(counts(features('goliath', 4))).toStrictEqual([]);
  expect(counts(features('goliath', 5))).toStrictEqual([
    ['large-form', 'bonus', 'large-form', 1, 0],
  ]);
});

test.each([
  ['fires-burn', { damage: { dice: '1d10', damageTypeId: 'fire' }, conditionId: null }],
  ['frosts-chill', { damage: { dice: '1d6', damageTypeId: 'cold' }, conditionId: null }],
  ['hills-tumble', { damage: null, conditionId: 'prone' }],
])('a goliath of %s adds to its blows', (id, blow) => {
  expect(features('goliath', 1, giant(id))).toStrictEqual([
    { id, economy: 'none', counter: { id: 'giant-ancestry', max: 2, onShortRest: 0 }, blow },
  ]);
});

test('a goliath of the clouds jumps with its bonus action, and the reactions of others are not of its turn', () => {
  expect(counts(features('goliath', 9, giant('clouds-jaunt')))).toStrictEqual([
    ['clouds-jaunt', 'bonus', 'giant-ancestry', 4, 0],
    ['large-form', 'bonus', 'large-form', 1, 0],
  ]);
  expect(features('goliath', 1, giant('stones-endurance'))).toStrictEqual([]);
});

test('a dwarf feels the stone, and an orc rushes and gets it back in any rest', () => {
  expect(counts(features('dwarf'))).toStrictEqual([
    ['stonecunning', 'bonus', 'stonecunning', 2, 0],
  ]);
  expect(features('orc', 5)).toStrictEqual([
    {
      id: 'adrenaline-rush',
      economy: 'bonus',
      counter: { id: 'adrenaline-rush', max: 3, onShortRest: 3 },
      temporaryHitPoints: 3,
    },
  ]);
  expect(features('human')).toStrictEqual([]);
});

test('what a character may do in its turn is of its classes and then of its species', () => {
  const cleric = makeCharacter({
    speciesId: 'dragonborn',
    speciesChoices: red,
    classes: [classLevels('bard', 1)],
  });
  const found = turnFeatures(cleric, full, (ability) => ({ cha: 3, con: 1 })[ability]);
  expect(found.map(({ id }) => id)).toStrictEqual([
    'bardic-inspiration',
    'breath-cone',
    'breath-line',
  ]);
  expect(found[0]?.counter?.max).toBe(3);
  expect(found[1]?.breath?.dc).toBe(11);
});
