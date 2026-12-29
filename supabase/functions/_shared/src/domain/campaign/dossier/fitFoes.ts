// Generated from src/domain/campaign/dossier/fitFoes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { EncounterXpBudget, MonsterIndexEntry } from '../../rules/RuleProfile.ts';
import type { Dossier, DossierEncounter, DossierFoe } from './Dossier.ts';
import { FOE_SEPARATOR, foePartOf } from './foeText.ts';

export type Foe = Pick<MonsterIndexEntry, 'id' | 'name' | 'type' | 'sizes' | 'challengeRating'>;

/** From rating 1 on. */
const XP = [
  200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900, 7200, 8400, 10000, 11500, 13000, 15000,
  18000, 20000, 22000, 25000, 33000, 41000, 50000, 62000, 75000, 90000, 105000, 120000, 135000,
  155000,
];
const XP_BELOW_ONE = new Map([
  [0, 10],
  [0.125, 25],
  [0.25, 50],
  [0.5, 100],
]);

export const xpOfRating = (rating: number): number =>
  XP_BELOW_ONE.get(rating) ?? (XP[rating - 1] as number);

/** The most that a hard fight of the rules has for these characters. */
export const mostFor = (levels: readonly number[], budgets: readonly EncounterXpBudget[]): number =>
  levels.reduce((total, level) => total + (budgets[level - 1]?.high ?? 0), 0);

type Group = {
  foe: Foe;
  count: number;
  name?: string | undefined;
  /** The adventure names it, so it never goes missing. */
  isSomebody: boolean;
};

/** Null with a creature that is not in the bestiary, or with none. */
function groupsOf(foeList: readonly DossierFoe[], bestiary: readonly Foe[]): Group[] | null {
  const groups = foeList.flatMap(({ monsterId, count, name }) => {
    const foe = bestiary.find(({ id }) => id === monsterId);
    return foe ? [{ foe, count, name, isSomebody: name !== undefined }] : [];
  });
  return groups.length === 0 || groups.length < foeList.length ? null : groups;
}

const xpOf = ({ foe }: Group): number => xpOfRating(foe.challengeRating);

const total = (groups: readonly Group[]): number =>
  groups.reduce((sum, group) => sum + group.count * xpOf(group), 0);

export const isTooHard = (
  { foeList }: Pick<DossierEncounter, 'foeList'>,
  bestiary: readonly Foe[],
  most: number,
): boolean => {
  const groups = groupsOf(foeList, bestiary);
  return groups !== null && total(groups) > most;
};

/** A monster that goes by a name passes for a person. */
const kindOf = ({ foe, name }: Group): string =>
  foe.type === 'monstrosity' && name !== undefined ? 'humanoid' : foe.type;

/** The strongest of its kind worth at most `most`, better if of its size, or the weakest there is. */
function weaker(group: Group, groups: readonly Group[], bestiary: readonly Foe[], most: number) {
  const kin = bestiary
    .filter(
      ({ id, type, challengeRating }) =>
        type === kindOf(group) &&
        challengeRating < group.foe.challengeRating &&
        !groups.some(({ foe }) => foe.id === id),
    )
    .sort((a, b) => b.challengeRating - a.challengeRating || a.id.localeCompare(b.id));
  const fits = kin.filter(({ challengeRating }) => xpOfRating(challengeRating) <= most);
  const alike = fits.find(({ sizes }) => sizes.some((size) => group.foe.sizes.includes(size)));
  return alike ?? fits[0] ?? kin.at(-1);
}

/** One foe less, a weaker one in its place, or one kind of the nameless less; null when nothing more can give. */
function eased(groups: readonly Group[], bestiary: readonly Foe[], most: number): Group[] | null {
  const crowd = groups.reduce((most, group) => (group.count > most.count ? group : most));
  if (crowd.count > 1) {
    return groups.map((group) => (group === crowd ? { ...group, count: group.count - 1 } : group));
  }
  const chief = groups.reduce((top, group) => (xpOf(group) > xpOf(top) ? group : top));
  const left = most - (total(groups) - xpOf(chief));
  const foe = weaker(chief, groups, bestiary, left);
  if (foe) {
    const name = chief.name ?? chief.foe.name;
    return groups.map((group) => (group === chief ? { ...group, foe, name } : group));
  }
  const extra = groups.filter((group) => group !== chief && !group.isSomebody).at(-1);
  return extra ? groups.filter((group) => group !== extra) : null;
}

function fitEncounter(
  encounter: DossierEncounter,
  bestiary: readonly Foe[],
  most: number,
): DossierEncounter {
  let groups = groupsOf(encounter.foeList, bestiary);
  if (groups === null || total(groups) <= most) return encounter;
  while (total(groups) > most) {
    const next = eased(groups, bestiary, most);
    if (next === null) break;
    groups = next;
  }
  return {
    ...encounter,
    foes: groups
      .map(({ foe, count, name }) =>
        foePartOf({ count, name: foe.name, ...(name === undefined ? {} : { called: name }) }),
      )
      .join(FOE_SEPARATOR),
    foeList: groups.map(({ foe, count, name }) => ({
      monsterId: foe.id,
      count,
      ...(name === undefined ? {} : { name }),
    })),
  };
}

/** Fewer or weaker foes where a fight is too much for the group; who is who and the story stay. */
export const fitDossier = (dossier: Dossier, bestiary: readonly Foe[], most: number): Dossier => ({
  ...dossier,
  encounters: dossier.encounters.map((encounter) => fitEncounter(encounter, bestiary, most)),
});
