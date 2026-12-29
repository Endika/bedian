import { describe, expect, test } from 'vitest';
import { catalog } from '../../../../src/content/catalog';
import { loadMonsterIndex, loadSrdLayer } from '../../../../src/content/srd-5.2';
import type { DossierFoe } from '../../../../src/domain/campaign/dossier/Dossier';
import {
  type Foe,
  fitDossier,
  isTooHard,
  mostFor,
  xpOfRating,
} from '../../../../src/domain/campaign/dossier/fitFoes';
import { makeDossier } from './dossierFixtures';

const { encounterXpBudget = [] } = await loadSrdLayer();

const foe = (id: string, challengeRating: number, type = 'undead', size = 'medium') => ({
  id,
  name: id.toUpperCase(),
  type,
  sizes: [size],
  challengeRating,
});

const bestiary: Foe[] = [
  foe('zombie', 0.25),
  foe('skeleton', 0.25),
  foe('shadow', 0.5),
  foe('ghoul', 1),
  foe('ghast', 2),
  foe('wight', 3),
  foe('bone-horse', 2, 'undead', 'large'),
  foe('doppelganger', 3, 'monstrosity'),
  foe('death-dog', 1, 'monstrosity'),
  foe('spy', 1, 'humanoid'),
  foe('wisp', 4, 'undead', 'tiny'),
  foe('claw', 0, 'undead', 'tiny'),
  foe('wolf', 0.25, 'beast'),
  foe('bat', 0, 'beast'),
  foe('cube', 5, 'ooze', 'large'),
  foe('ooze', 3, 'ooze'),
  foe('statue', 2, 'construct'),
  foe('golem', 2, 'construct'),
  { ...foe('imp', 2, 'fiend'), sizes: ['small', 'medium'] },
  foe('hound', 1, 'fiend', 'large'),
  { ...foe('quasit', 0.5, 'fiend'), sizes: ['tiny', 'small'] },
  foe('hag', 3, 'fey'),
  foe('blink-dog', 1, 'fey'),
  foe('jelly', 2, 'ooze'),
];

const dossierOf = (...foeLists: DossierFoe[][]) => {
  const [encounter] = makeDossier().encounters;
  return makeDossier({
    encounters: foeLists.map((foeList) => ({ ...encounter!, foes: 'como estaba', foeList })),
  });
};

const fitted = (most: number, ...foeList: DossierFoe[]) => {
  const [encounter] = fitDossier(dossierOf(foeList), bestiary, most).encounters;
  return { foes: encounter?.foes, foeList: encounter?.foeList };
};

test('the worth of a rating is that of the rules', () => {
  expect([0, 0.125, 0.25, 0.5, 1, 5, 20, 30].map(xpOfRating)).toStrictEqual([
    10, 25, 50, 100, 200, 1800, 25000, 155000,
  ]);
});

test('a group can take a hard fight for each of its characters', () => {
  expect(mostFor([1, 1, 3], encounterXpBudget)).toBe(600);
  expect(mostFor([99], encounterXpBudget)).toBe(0);
});

describe('a fight is too much', () => {
  const hard = (most: number, ...foeList: DossierFoe[]) => isTooHard({ foeList }, bestiary, most);

  test('only past what the group can take', () => {
    expect(hard(150, { monsterId: 'zombie', count: 3 })).toBe(false);
    expect(hard(149, { monsterId: 'zombie', count: 3 })).toBe(true);
  });

  test('never with nobody in it, or somebody unknown', () => {
    expect(hard(-1)).toBe(false);
    expect(hard(0, { monsterId: 'wight', count: 9 }, { monsterId: 'kraken', count: 1 })).toBe(
      false,
    );
  });
});

describe('fitting a fight to the group', () => {
  test('leaves alone what the group can take, and what it cannot measure', () => {
    const dossier = dossierOf(
      [{ monsterId: 'zombie', count: 2 }],
      [{ monsterId: 'kraken', count: 1 }],
      [],
    );
    expect(fitDossier(dossier, bestiary, 100)).toStrictEqual(dossier);
  });

  test('takes from the largest crowd first, one by one', () => {
    expect(
      fitted(350, { monsterId: 'ghoul', count: 1 }, { monsterId: 'zombie', count: 5 }),
    ).toStrictEqual({
      foes: '1 × GHOUL; 3 × ZOMBIE',
      foeList: [
        { monsterId: 'ghoul', count: 1 },
        { monsterId: 'zombie', count: 3 },
      ],
    });
  });

  test('gives a lone foe the strongest body of its kind that fits, and keeps who it is', () => {
    expect(fitted(449, { monsterId: 'wight', count: 1, name: 'Brann' })).toStrictEqual({
      foes: '1 × GHOUL (Brann)',
      foeList: [{ monsterId: 'ghoul', count: 1, name: 'Brann' }],
    });
    expect(fitted(50, { monsterId: 'wight', count: 1 })).toStrictEqual({
      foes: '1 × SKELETON (WIGHT)',
      foeList: [{ monsterId: 'skeleton', count: 1, name: 'WIGHT' }],
    });
  });

  test('keeps a monster that goes by a name in the shape of a person', () => {
    const monster = { monsterId: 'doppelganger', count: 1 };
    expect(fitted(200, { ...monster, name: 'Maelis' }).foes).toBe('1 × SPY (Maelis)');
    expect(fitted(200, monster).foes).toBe('1 × DEATH-DOG (DOPPELGANGER)');
    expect(fitted(200, { monsterId: 'hag', count: 1, name: 'Junco' }).foes).toBe('1 × SPY (Junco)');
  });

  test('weakens the chief, not its guard, and never twins them', () => {
    expect(
      fitted(100, { monsterId: 'skeleton', count: 1 }, { monsterId: 'wight', count: 1 }).foeList,
    ).toStrictEqual([
      { monsterId: 'skeleton', count: 1 },
      { monsterId: 'zombie', count: 1, name: 'WIGHT' },
    ]);
  });

  test('begins with the first of two alike', () => {
    expect(
      fitted(150, { monsterId: 'zombie', count: 2 }, { monsterId: 'skeleton', count: 2 }).foeList,
    ).toStrictEqual([
      { monsterId: 'zombie', count: 1 },
      { monsterId: 'skeleton', count: 2 },
    ]);
    expect(
      fitted(800, { monsterId: 'ghast', count: 1 }, { monsterId: 'bone-horse', count: 1 }).foeList,
    ).toStrictEqual([
      { monsterId: 'ghoul', count: 1, name: 'GHAST' },
      { monsterId: 'bone-horse', count: 1 },
    ]);
  });

  test('leaves a foe as it is when its kind has only others as strong', () => {
    expect(fitted(10, { monsterId: 'statue', count: 1 }).foeList).toStrictEqual([
      { monsterId: 'statue', count: 1 },
    ]);
  });

  test('a foe of several sizes is like any that shares one', () => {
    expect(fitted(200, { monsterId: 'imp', count: 1 }).foes).toBe('1 × QUASIT (IMP)');
  });

  test('lets the guard go when nobody can be weaker', () => {
    expect(
      fitted(460, { monsterId: 'jelly', count: 1 }, { monsterId: 'wolf', count: 1 }).foeList,
    ).toStrictEqual([{ monsterId: 'jelly', count: 1 }]);
  });

  test('never loses somebody with a name', () => {
    expect(
      fitted(
        460,
        { monsterId: 'jelly', count: 1 },
        { monsterId: 'bat', count: 1 },
        { monsterId: 'wolf', count: 1, name: 'Colmillo' },
      ).foeList,
    ).toStrictEqual([
      { monsterId: 'jelly', count: 1 },
      { monsterId: 'wolf', count: 1, name: 'Colmillo' },
    ]);
  });

  test('takes another size only when none of its own fits', () => {
    expect(fitted(450, { monsterId: 'wisp', count: 1 }).foes).toBe('1 × CLAW (WISP)');
    expect(fitted(450, { monsterId: 'cube', count: 1 }).foes).toBe('1 × JELLY (CUBE)');
  });

  test('ends with the weakest there is when even that is too much', () => {
    expect(fitted(10, { monsterId: 'ooze', count: 2 }).foeList).toStrictEqual([
      { monsterId: 'jelly', count: 1, name: 'OOZE' },
    ]);
  });
});

describe('the adventures of the catalogue', () => {
  test.each(catalog.map((entry) => [entry.slug, entry] as const))(
    '%s can be fitted to a lone beginner',
    async (_slug, { dossier }) => {
      const bestiary = await loadMonsterIndex();
      const most = mostFor([1], encounterXpBudget);
      const count = (one: typeof dossier) =>
        one.encounters.filter((fight) => isTooHard(fight, bestiary, most)).length;
      expect([count(dossier), count(fitDossier(dossier, bestiary, most))]).toStrictEqual([
        expect.any(Number),
        0,
      ]);
    },
  );
});
