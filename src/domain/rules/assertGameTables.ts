import { ProfileError } from './ProfileError';
import type { RuleProfile } from './RuleProfile';

type Ids = ReadonlySet<string>;

const idSet = (entries: readonly { readonly id: string }[]): Ids =>
  new Set(entries.map((entry) => entry.id));

const byDescending = (a: number, b: number): number => b - a;

function known(owner: string, kind: string, ids: Ids, id: string): void {
  if (!ids.has(id)) {
    throw new ProfileError(`${owner} references unknown ${kind} "${id}"`);
  }
}

function coversEveryClass(owner: string, classIds: Ids, listed: readonly string[]): void {
  for (const classId of listed) {
    known(owner, 'class', classIds, classId);
  }
  if (new Set(listed).size !== listed.length || listed.length !== classIds.size) {
    throw new ProfileError(`${owner} must list each class once`);
  }
}

function assertScoreArrays(profile: RuleProfile): void {
  const classIds = idSet(profile.classes);
  const abilityIds = idSet(profile.abilities);
  const { standardArray, standardArrayByClass } = profile.abilityScoreGeneration;
  const owner = 'abilityScoreGeneration.standardArrayByClass';
  coversEveryClass(
    owner,
    classIds,
    standardArrayByClass.map(({ classId }) => classId),
  );
  for (const { classId, scores } of standardArrayByClass) {
    for (const abilityId of Object.keys(scores)) {
      known(`${owner} "${classId}"`, 'ability', abilityIds, abilityId);
    }
    const assigned = Object.values(scores).sort(byDescending);
    if (assigned.join() !== [...standardArray].sort(byDescending).join()) {
      throw new ProfileError(`${owner} "${classId}" must assign the standard array`);
    }
  }
}

function assertLanguageTables(profile: RuleProfile): void {
  const languageIds = idSet(profile.languages);
  const rareIds = idSet(profile.languages.filter(({ rare }) => rare));
  const { standard } = profile.languageTables;
  const owner = 'languageTables.standard';
  const message = `${owner} must cover each roll once, in order`;
  const notRare = (languageId: string): void => {
    known(owner, 'language', languageIds, languageId);
    if (rareIds.has(languageId)) {
      throw new ProfileError(`${owner} lists the rare language "${languageId}"`);
    }
  };
  notRare(standard.knownByAllId);
  let nextRoll = 1;
  for (const { minRoll, maxRoll, languageId } of standard.rows) {
    notRare(languageId);
    if (minRoll !== nextRoll || maxRoll < minRoll) {
      throw new ProfileError(message);
    }
    nextRoll = maxRoll + 1;
  }
  if (nextRoll !== standard.sides + 1) {
    throw new ProfileError(message);
  }
}

function assertLevelAdvancement(profile: RuleProfile): void {
  const classIds = idSet(profile.classes);
  const { levelOneHitPoints, fixedHitPoints } = profile.levelAdvancement;
  const tables = {
    'levelAdvancement.levelOneHitPoints': levelOneHitPoints,
    'levelAdvancement.fixedHitPoints': fixedHitPoints,
  };
  for (const [owner, table] of Object.entries(tables)) {
    for (const classId of Object.keys(table)) {
      known(owner, 'class', classIds, classId);
    }
    for (const classId of classIds) {
      const hitPoints = table[classId];
      if (hitPoints === undefined || !Number.isInteger(hitPoints) || hitPoints < 1) {
        throw new ProfileError(`${owner} needs positive whole hit points for "${classId}"`);
      }
    }
  }
}

function assertStartingBands(profile: RuleProfile): void {
  const currencyIds = idSet(profile.currencies);
  const rarityIds = idSet(profile.magicItemRarities);
  const message = 'startingAtHigherLevels must cover each level from 2 on, in order';
  let nextLevel = 2;
  for (const { minLevel, maxLevel, gold, magicItems } of profile.startingAtHigherLevels) {
    const band = `startingAtHigherLevels ${minLevel}-${maxLevel}`;
    if (minLevel !== nextLevel || maxLevel < minLevel) {
      throw new ProfileError(message);
    }
    nextLevel = maxLevel + 1;
    if (gold !== null) {
      known(band, 'currency', currencyIds, gold.currencyId);
    }
    for (const { rarityId } of magicItems) {
      known(band, 'magicItemRarity', rarityIds, rarityId);
    }
  }
  if (nextLevel !== profile.maxLevel + 1) {
    throw new ProfileError(message);
  }
}

function assertMulticlassing(profile: RuleProfile): void {
  const abilityIds = idSet(profile.abilities);
  const itemIds = idSet(profile.items);
  const categoryIds = idSet(profile.itemCategories);
  const casterIds = idSet(profile.classes.filter(({ spellcasting }) => spellcasting !== null));
  const { classes, casterSpellSlots } = profile.multiclassing;
  coversEveryClass(
    'multiclassing',
    idSet(profile.classes),
    classes.map(({ classId }) => classId),
  );
  for (const { classId, prerequisite, casterShare, proficiencies } of classes) {
    const where = `multiclassing "${classId}"`;
    for (const abilityId of prerequisite.abilityIds) {
      known(where, 'ability', abilityIds, abilityId);
    }
    if (casterShare !== null && !casterIds.has(classId)) {
      throw new ProfileError(`${where} counts as a spellcaster but the class casts no spells`);
    }
    for (const toolId of proficiencies.toolIds) {
      known(where, 'item', itemIds, toolId);
    }
    if (proficiencies.toolChoices !== null) {
      known(where, 'category', categoryIds, proficiencies.toolChoices.categoryId);
    }
  }
  if (
    casterSpellSlots.length !== profile.maxLevel ||
    casterSpellSlots.some((row) => row.length !== 9)
  ) {
    throw new ProfileError('multiclassing.casterSpellSlots needs a row of 9 per level');
  }
}

function assertTravel(profile: RuleProfile): void {
  const skillIds = idSet(profile.skills);
  const paceIds = idSet(profile.travel.paces);
  for (const { id, effects } of profile.travel.paces) {
    for (const { skillIds: affected } of effects) {
      for (const skillId of affected) {
        known(`travel pace "${id}"`, 'skill', skillIds, skillId);
      }
    }
  }
  for (const { id, maxPaceId } of profile.travel.terrains) {
    if (maxPaceId !== null) {
      known(`travel terrain "${id}"`, 'pace', paceIds, maxPaceId);
    }
  }
}

function assertRowsPerLevel(profile: RuleProfile): void {
  if (profile.encounterXpBudget.length !== profile.maxLevel) {
    throw new ProfileError(`encounterXpBudget must have one entry per level (${profile.maxLevel})`);
  }
  if (profile.trinkets.some(({ roll }, index) => roll !== index + 1)) {
    throw new ProfileError('trinkets must cover each roll from 1 on, in order');
  }
  for (const { id, severities } of profile.traps) {
    for (const { minLevel, maxLevel } of severities) {
      if (minLevel < 1 || maxLevel < minLevel) {
        throw new ProfileError(`trap "${id}" has an invalid range of levels`);
      }
    }
  }
}

/** Refuses the tables of creation and game tools that disagree with the rest of the profile. */
export function assertGameTables(profile: RuleProfile): void {
  assertScoreArrays(profile);
  assertLanguageTables(profile);
  assertLevelAdvancement(profile);
  assertStartingBands(profile);
  assertMulticlassing(profile);
  assertTravel(profile);
  assertRowsPerLevel(profile);
}
