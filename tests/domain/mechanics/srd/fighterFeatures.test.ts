import { expect, test } from 'vitest';
import { fighterFeatures } from '../../../../src/domain/mechanics/srd/fighterFeatures';
import { full } from '../../../application/ai/contextFixtures';

const levels = (classId: string, level: number) => ({
  classes: [
    { classId: 'wizard', subclassId: null, level: 1, hitPointRolls: [] },
    { classId, subclassId: null, level, hitPointRolls: [] },
  ],
});

test('a fighter counts Second Wind by the table of the class, and Action Surge from level 2', () => {
  const uses = (level: number) =>
    fighterFeatures(levels('fighter', level), full).map(({ id, max, healing }) => [
      id,
      max,
      healing,
    ]);
  expect(uses(1)).toStrictEqual([['second-wind', 2, '1d10+1']]);
  expect(uses(2)).toStrictEqual([
    ['second-wind', 2, '1d10+2'],
    ['action-surge', 1, undefined],
  ]);
  expect(uses(4)[0]).toStrictEqual(['second-wind', 3, '1d10+4']);
  expect(uses(16)[1]).toStrictEqual(['action-surge', 1, undefined]);
  expect(uses(17)[1]).toStrictEqual(['action-surge', 2, undefined]);
});

test('nobody else counts them, nor a fighter the rules say nothing of', () => {
  expect(fighterFeatures(levels('rogue', 5), full)).toStrictEqual([]);
  expect(fighterFeatures(levels('fighter', 5), { classes: [] })).toStrictEqual([]);
  const bare = full.classes.map((one) => ({ ...one, progression: [] }));
  expect(fighterFeatures(levels('fighter', 5), { classes: bare })).toStrictEqual([]);
});
