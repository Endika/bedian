// Generated from src/domain/rules/assertReferences.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { assertEffects } from './assertEffects.ts';
import { ProfileError } from './ProfileError.ts';
import { type ProfileIds, profileIds } from './profileIds.ts';
import type {
  CharacterClass,
  ClassFeature,
  FeatureChoice,
  Item,
  Monster,
  RuleProfile,
  Species,
  Subclass,
} from './RuleProfile.ts';

type Check = (profile: RuleProfile, ids: ProfileIds) => void;

function checkItem(owner: string, item: Item, ids: ProfileIds): void {
  ids.money(owner, item.cost);
  ids.all(owner, 'category', item.categories);
  ids.all(
    owner,
    'item',
    (item.contents ?? []).map(({ itemId }) => itemId),
  );
}

const checkEquipment: Check = ({ items, weapons, armors }, ids) => {
  for (const item of items) checkItem(`item "${item.id}"`, item, ids);
  for (const weapon of weapons) {
    const owner = `weapon "${weapon.id}"`;
    checkItem(owner, weapon, ids);
    ids.all(owner, 'weaponProperty', weapon.properties);
    ids.one(owner, 'weaponMastery', weapon.mastery);
    ids.one(owner, 'item', weapon.ammunition);
  }
  for (const armor of armors) checkItem(`armor "${armor.id}"`, armor, ids);
};

const spellIds = (spells: readonly { readonly spellId: string }[]) =>
  spells.map(({ spellId }) => spellId);

function checkSpecies({ id, spells, choices }: Species, ids: ProfileIds): void {
  const owner = `species "${id}"`;
  ids.all(owner, 'spell', spellIds(spells));
  for (const choice of choices) {
    if (choice.kind === 'skill') ids.all(owner, 'skill', choice.skillIds);
    if (choice.kind !== 'lineage') continue;
    for (const option of choice.options) {
      ids.all(`${owner} lineage "${option.id}"`, 'spell', spellIds(option.spells));
    }
  }
}

const checkOrigins: Check = ({ species, feats, backgrounds }, ids) => {
  for (const one of species) checkSpecies(one, ids);
  for (const { id, prerequisite } of feats) {
    ids.all(`feat "${id}"`, 'ability', prerequisite?.abilityScore?.abilities ?? []);
  }
  for (const background of backgrounds) {
    const owner = `background "${background.id}"`;
    ids.one(owner, 'feat', background.originFeat);
    ids.one(owner, 'class', background.originFeatOption);
    ids.reference(owner, background.toolProficiency);
    ids.all(owner, 'ability', background.abilityOptions);
    ids.all(owner, 'skill', background.skillProficiencies);
    ids.packages(owner, background.equipment);
  }
};

const unknown = (owner: string, kind: 'option' | 'progression', id: string) =>
  new ProfileError(`${owner} references unknown ${kind} "${id}"`);

function checkChoice(
  owner: string,
  choice: FeatureChoice,
  columns: ReadonlySet<string>,
  ids: ProfileIds,
): void {
  if (choice.kind === 'skill') ids.all(owner, 'skill', choice.pool.skillIds ?? []);
  if (choice.kind !== 'options') return;
  const { options, countProgressionId } = choice;
  for (const { prerequisite } of options) {
    const needed = prerequisite?.optionId;
    if (needed !== undefined && !options.some(({ id }) => id === needed)) {
      throw unknown(owner, 'option', needed);
    }
  }
  if (countProgressionId !== null && !columns.has(countProgressionId)) {
    throw unknown(owner, 'progression', countProgressionId);
  }
}

function checkFeatures(
  owner: string,
  features: readonly ClassFeature[],
  columns: ReadonlySet<string>,
  ids: ProfileIds,
): void {
  for (const { id, choices } of features) {
    for (const choice of choices) checkChoice(`${owner} feature "${id}"`, choice, columns, ids);
  }
}

function checkPreparedSpells(owner: string, subclass: Subclass, ids: ProfileIds): void {
  const options = new Set(
    subclass.features
      .flatMap(({ choices }) => choices)
      .filter((choice) => choice.kind === 'options')
      .flatMap((choice) => choice.options)
      .map(({ id }) => id),
  );
  for (const { optionId, spellIds: spells } of subclass.alwaysPreparedSpells) {
    if (optionId !== undefined && !options.has(optionId)) throw unknown(owner, 'option', optionId);
    ids.all(owner, 'spell', spells);
  }
}

function checkClass(characterClass: CharacterClass, ids: ProfileIds): void {
  const owner = `class "${characterClass.id}"`;
  const { spellcasting } = characterClass;
  ids.all(owner, 'ability', characterClass.primaryAbilities);
  ids.all(owner, 'ability', characterClass.savingThrows);
  if (spellcasting) ids.one(owner, 'ability', spellcasting.ability);
  ids.all(owner, 'skill', characterClass.skillChoices.options);
  ids.all(owner, 'weapon', characterClass.weaponProficiencies.weaponIds);
  ids.packages(owner, characterClass.startingEquipment);
  const { granted, choices } = characterClass.toolProficiencies;
  for (const tool of [...granted, ...choices.flatMap(({ from }) => from)]) {
    ids.reference(owner, tool);
  }
  const columns = new Set(characterClass.progression.map(({ id }) => id));
  checkFeatures(owner, characterClass.features, columns, ids);
  for (const subclass of characterClass.subclasses) {
    const subclassOwner = `${owner} subclass "${subclass.id}"`;
    checkFeatures(subclassOwner, subclass.features, columns, ids);
    checkPreparedSpells(subclassOwner, subclass, ids);
  }
}

const checkTreasure: Check = ({ magicItems, poisons }, ids) => {
  for (const magicItem of magicItems) {
    const owner = `magic item "${magicItem.id}"`;
    ids.one(owner, 'magicItemCategory', magicItem.category);
    ids.one(owner, 'magicItemRarity', magicItem.rarity);
    for (const { id, rarity } of magicItem.variants) {
      ids.one(`${owner} variant "${id}"`, 'magicItemRarity', rarity);
    }
    ids.all(owner, 'item', magicItem.base?.itemIds ?? []);
  }
  for (const { id, type, cost } of poisons) {
    ids.one(`poison "${id}"`, 'poisonType', type);
    ids.money(`poison "${id}"`, cost);
  }
};

function checkMonster(monster: Monster, ids: ProfileIds): void {
  const owner = `monster "${monster.id}"`;
  ids.all(owner, 'creatureSize', monster.sizes);
  ids.one(owner, 'creatureSize', monster.swarmSize);
  ids.one(owner, 'creatureType', monster.type);
  ids.all(
    owner,
    'speedMode',
    monster.speeds.map(({ modeId }) => modeId),
  );
  ids.all(
    owner,
    'ability',
    monster.abilities.map(({ abilityId }) => abilityId),
  );
  ids.all(
    owner,
    'skill',
    monster.skills.map(({ skillId }) => skillId),
  );
  for (const modifier of [
    ...monster.damageVulnerabilities,
    ...monster.damageResistances,
    ...monster.damageImmunities,
  ]) {
    if ('damageTypeId' in modifier) ids.one(owner, 'damageType', modifier.damageTypeId);
  }
  ids.all(
    owner,
    'condition',
    monster.conditionImmunities.map(({ conditionId }) => conditionId),
  );
  ids.all(
    owner,
    'sense',
    monster.senses.map(({ senseId }) => senseId),
  );
  ids.all(owner, 'language', monster.languages.languageIds);
}

const checkTexts: Check = ({ ruleEntries, ruleSections, spells }, ids) => {
  for (const { id, tag, seeAlso } of ruleEntries) {
    ids.one(`rule entry "${id}"`, 'ruleEntry', tag);
    ids.all(`rule entry "${id}"`, 'ruleEntry', seeAlso);
  }
  for (const { id, parentId } of ruleSections) {
    ids.one(`rule section "${id}"`, 'ruleSection', parentId);
  }
  for (const { id, school, classes, effect } of spells) {
    ids.one(`spell "${id}"`, 'spellSchool', school);
    ids.all(`spell "${id}"`, 'class', classes);
    if (effect === undefined || effect.kind === 'heal') continue;
    ids.one(`spell "${id}"`, 'damageType', effect.damageTypeId);
  }
};

export function assertReferences(profile: RuleProfile): void {
  const ids = profileIds(profile);
  for (const { id, ability } of profile.skills) ids.one(`skill "${id}"`, 'ability', ability);
  checkEquipment(profile, ids);
  checkOrigins(profile, ids);
  assertEffects(profile, ids);
  for (const characterClass of profile.classes) checkClass(characterClass, ids);
  checkTreasure(profile, ids);
  for (const monster of profile.monsters) checkMonster(monster, ids);
  checkTexts(profile, ids);
}
