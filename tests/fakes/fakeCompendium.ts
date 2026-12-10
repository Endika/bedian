import type {
  CompendiumCounts,
  CompendiumRepository,
} from '../../src/application/compendium/CompendiumRepository';
import {
  backgrounds,
  classBook,
  equipmentBook,
  feats,
  lookups,
  magicItemBook,
  monsterBook,
  monsters,
  ruleBook,
  species,
  spellBook,
} from './compendiumData';

export type FakeCompendium = CompendiumRepository & {
  calls: string[];
  /** Makes the next `count` loads of the method fail. */
  failNext(method: keyof CompendiumRepository, count?: number): void;
  /** Holds every load of the method until the returned function is called. */
  hold(method: keyof CompendiumRepository): () => void;
};

export const FAKE_COUNTS: CompendiumCounts = {
  spells: 5,
  monsters: 5,
  'magic-items': 5,
  equipment: 9,
  classes: 3,
  species: 2,
  backgrounds: 3,
  feats: 4,
  rules: 7,
};

export function createFakeCompendium(
  overrides: Partial<CompendiumRepository> = {},
): FakeCompendium {
  const calls: string[] = [];
  const failures = new Map<string, number>();
  const holds = new Map<string, Promise<void>>();

  const load = <T>(method: keyof CompendiumRepository, value: () => T) => {
    return async (): Promise<T> => {
      calls.push(method);
      const hold = holds.get(method);
      if (hold) await hold;
      const left = failures.get(method) ?? 0;
      if (left > 0) {
        failures.set(method, left - 1);
        throw new Error('offline');
      }
      return value();
    };
  };

  const monster = load('monster', () => monsters);
  return {
    calls,
    failNext: (method, count = 1) => failures.set(method, count),
    hold(method) {
      let release = () => {};
      holds.set(
        method,
        new Promise<void>((resolve) => {
          release = () => {
            holds.delete(method);
            resolve();
          };
        }),
      );
      return release;
    },
    counts: () => FAKE_COUNTS,
    lookups: load('lookups', () => lookups),
    abilities: load('abilities', () => lookups.abilities),
    skills: load('skills', () => lookups.skills),
    terms: load('terms', () => lookups),
    spells: load('spells', () => spellBook),
    monsters: load('monsters', () => monsterBook),
    async monster(id) {
      const all = await monster();
      return all.find((candidate) => candidate.id === id) ?? null;
    },
    magicItems: load('magicItems', () => magicItemBook),
    equipment: load('equipment', () => equipmentBook),
    classes: load('classes', () => classBook),
    species: load('species', () => species),
    backgrounds: load('backgrounds', () => backgrounds),
    feats: load('feats', () => feats),
    rules: load('rules', () => ruleBook),
    ...overrides,
  };
}
