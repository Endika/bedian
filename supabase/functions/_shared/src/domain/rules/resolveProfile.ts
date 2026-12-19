// Generated from src/domain/rules/resolveProfile.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { assertGameTables } from './assertGameTables.ts';
import { ProfileError } from './ProfileError.ts';
import type {
  AbilityId,
  CharacterClass,
  Effect,
  EquipmentPackage,
  FeatureChoice,
  Item,
  ItemReference,
  ItemStack,
  Money,
  ProfileCollections,
  ProfileScalars,
  RuleProfile,
  SpeciesChoice,
} from './RuleProfile.ts';

interface RemoveOperation {
  readonly id: string;
  readonly remove: true;
}

function isRemoval(operation: {
  readonly id: string;
  readonly remove?: boolean;
}): operation is RemoveOperation {
  return operation.remove === true;
}

type CollectionOperation<T extends { readonly id: string }> = T | RemoveOperation;

/**
 * A partial profile. Scalar fields replace the lower value. Each collection
 * is a list of operations applied in order: an item with a new id is added,
 * an item with an existing id replaces the whole existing item (no field-level
 * merge), and `{ id, remove: true }` removes it. Within one layer an id may be
 * defined only once (remove then add is allowed).
 */
export type ProfileLayer = Partial<ProfileScalars> & {
  readonly [K in keyof ProfileCollections]?: readonly CollectionOperation<
    ProfileCollections[K][number]
  >[];
};

const SCALAR_KEYS = Object.keys({
  id: 0,
  name: 0,
  mechanicsId: 0,
  baseCurrencyId: 0,
  maxLevel: 0,
  xpByLevel: 0,
  proficiencyBonusByLevel: 0,
  abilityScoreGeneration: 0,
  languageTables: 0,
  levelAdvancement: 0,
  startingAtHigherLevels: 0,
  multiclassing: 0,
  travel: 0,
  encounterXpBudget: 0,
} satisfies Record<keyof ProfileScalars, 0>) as (keyof ProfileScalars)[];

const COLLECTION_KEYS = Object.keys({
  abilities: 0,
  skills: 0,
  languages: 0,
  species: 0,
  backgrounds: 0,
  classes: 0,
  feats: 0,
  spells: 0,
  spellSchools: 0,
  magicItems: 0,
  magicItemCategories: 0,
  magicItemRarities: 0,
  poisons: 0,
  poisonTypes: 0,
  damageTypes: 0,
  conditions: 0,
  ruleEntries: 0,
  ruleSections: 0,
  creatureTypes: 0,
  creatureSizes: 0,
  speedModes: 0,
  senses: 0,
  monsters: 0,
  weapons: 0,
  armors: 0,
  items: 0,
  itemCategories: 0,
  weaponProperties: 0,
  weaponMasteries: 0,
  currencies: 0,
  abbreviations: 0,
  trinkets: 0,
  alignments: 0,
  traps: 0,
  effects: 0,
} satisfies Record<keyof ProfileCollections, 0>) as (keyof ProfileCollections)[];

type Entries = Map<string, { readonly id: string }>;

function applyOperations(
  entries: Entries,
  operations: readonly CollectionOperation<{ readonly id: string }>[],
  where: string,
): void {
  const defined = new Set<string>();
  for (const operation of operations) {
    if (isRemoval(operation)) {
      if (!entries.delete(operation.id)) {
        throw new ProfileError(`${where} removes unknown id "${operation.id}"`);
      }
      defined.delete(operation.id);
    } else {
      if (defined.has(operation.id)) {
        throw new ProfileError(`${where} defines id "${operation.id}" twice`);
      }
      defined.add(operation.id);
      entries.set(operation.id, operation);
    }
  }
}

function assertBaseComplete(base: ProfileLayer): void {
  for (const key of [...SCALAR_KEYS, ...COLLECTION_KEYS]) {
    if (base[key] === undefined) {
      throw new ProfileError(`The base layer is incomplete: missing "${key}"`);
    }
  }
}

function assertConsistent(profile: RuleProfile): void {
  if (!Number.isInteger(profile.maxLevel) || profile.maxLevel < 1) {
    throw new ProfileError('maxLevel must be a positive integer');
  }
  for (const key of ['xpByLevel', 'proficiencyBonusByLevel'] as const) {
    if (profile[key].length !== profile.maxLevel) {
      throw new ProfileError(`${key} must have one entry per level (${profile.maxLevel})`);
    }
  }
  if (!profile.currencies.some((c) => c.id === profile.baseCurrencyId)) {
    throw new ProfileError(`baseCurrencyId "${profile.baseCurrencyId}" is not a known currency`);
  }
  for (const characterClass of profile.classes) {
    const tables: Record<string, readonly unknown[]> = {
      weaponMasteryByLevel: characterClass.weaponMasteryByLevel,
      ...(characterClass.spellcasting && {
        'spellcasting.cantripsKnown': characterClass.spellcasting.cantripsKnown,
        'spellcasting.spellsPrepared': characterClass.spellcasting.spellsPrepared,
        'spellcasting.spellSlots': characterClass.spellcasting.spellSlots,
      }),
    };
    for (const column of characterClass.progression) {
      tables[`progression "${column.id}"`] = column.values;
    }
    for (const [name, table] of Object.entries(tables)) {
      if (table.length < profile.maxLevel) {
        throw new ProfileError(
          `class "${characterClass.id}" ${name} needs at least ${profile.maxLevel} entries`,
        );
      }
    }
  }
}

const ids = (...collections: readonly (readonly { readonly id: string }[])[]) =>
  new Set(collections.flat().map((entry) => entry.id));

function effectAbilities(effect: Effect): readonly AbilityId[] {
  if ('abilities' in effect) return effect.abilities === 'all' ? [] : effect.abilities;
  if ('ability' in effect) return [effect.ability];
  return [];
}

type Check = (owner: string, kind: 'ability' | 'skill', id: string) => void;

/** Every effect belongs to a source of the profile, and only what its source can have. */
function assertEffects(profile: RuleProfile, check: Check): void {
  const classFeatures = new Map<string, CharacterClass>();
  for (const characterClass of profile.classes) {
    const features = [
      ...characterClass.features,
      ...characterClass.subclasses.flatMap((subclass) => subclass.features),
    ];
    for (const feature of features) {
      classFeatures.set(feature.id, characterClass);
      for (const option of [
        ...feature.choices
          .filter(
            (choice): choice is Extract<FeatureChoice, { kind: 'options' }> =>
              choice.kind === 'options',
          )
          .flatMap((choice) => choice.options),
        ...feature.choices
          .filter(
            (choice): choice is Extract<FeatureChoice, { kind: 'feat' }> => choice.kind === 'feat',
          )
          .flatMap((choice) => choice.alternatives),
      ]) {
        classFeatures.set(option.id, characterClass);
      }
    }
  }
  const others = ids(
    profile.feats,
    profile.species.flatMap(({ traits, choices }) => [
      ...traits,
      ...choices
        .filter(
          (choice): choice is Extract<SpeciesChoice, { kind: 'lineage' }> =>
            choice.kind === 'lineage',
        )
        .flatMap((choice) => choice.options),
    ]),
  );
  for (const { id, effects } of profile.effects) {
    const owner = classFeatures.get(id);
    if (owner === undefined && !others.has(id)) {
      throw new ProfileError(
        `effects of "${id}" belong to no class feature, option, trait, lineage option or feat`,
      );
    }
    for (const effect of effects) {
      if (owner === undefined && effect.kind === 'max-hp' && effect.scope === 'class') {
        throw new ProfileError(
          `effects of "${id}" count class levels but it is not a class feature`,
        );
      }
      if (
        effect.kind === 'speed-column' &&
        (owner === undefined ||
          !owner.progression.some((column) => column.id === effect.progressionId))
      ) {
        throw new ProfileError(
          `effects of "${id}" use the class table column "${effect.progressionId}", which its class lacks`,
        );
      }
      for (const ability of effectAbilities(effect)) {
        check(`effects of "${id}"`, 'ability', ability);
      }
      for (const skill of effect.kind === 'skill-bonus' ? effect.skillIds : []) {
        check(`effects of "${id}"`, 'skill', skill);
      }
    }
  }
}

function assertReferences(profile: RuleProfile): void {
  const known = {
    ability: ids(profile.abilities),
    skill: ids(profile.skills),
    feat: ids(profile.feats),
    currency: ids(profile.currencies),
    item: ids(profile.items, profile.weapons, profile.armors),
    category: ids(profile.itemCategories),
    weaponProperty: ids(profile.weaponProperties),
    weaponMastery: ids(profile.weaponMasteries),
    weapon: ids(profile.weapons),
    class: ids(profile.classes),
    spell: ids(profile.spells),
    spellSchool: ids(profile.spellSchools),
    magicItemCategory: ids(profile.magicItemCategories),
    magicItemRarity: ids(profile.magicItemRarities),
    poisonType: ids(profile.poisonTypes),
    damageType: ids(profile.damageTypes),
    condition: ids(profile.conditions),
    ruleEntry: ids(profile.ruleEntries),
    ruleSection: ids(profile.ruleSections),
    creatureType: ids(profile.creatureTypes),
    creatureSize: ids(profile.creatureSizes),
    speedMode: ids(profile.speedModes),
    sense: ids(profile.senses),
    language: ids(profile.languages),
  };
  const check = (owner: string, kind: keyof typeof known, id: string): void => {
    if (!known[kind].has(id)) {
      throw new ProfileError(`${owner} references unknown ${kind} "${id}"`);
    }
  };
  const checkMoney = (owner: string, money: Money | null): void => {
    if (money) {
      check(owner, 'currency', money.currencyId);
    }
  };
  const checkReference = (owner: string, reference: ItemReference): void => {
    if ('itemId' in reference) {
      check(owner, 'item', reference.itemId);
    } else {
      check(owner, 'category', reference.categoryId);
    }
  };
  const checkStack = (owner: string, stack: ItemStack): void => {
    if (!('chosenTool' in stack)) {
      checkReference(owner, stack);
    }
  };
  const checkPackages = (owner: string, packages: readonly EquipmentPackage[]): void => {
    for (const equipmentPackage of packages) {
      checkMoney(owner, equipmentPackage.money);
      for (const stack of equipmentPackage.items) {
        checkStack(owner, stack);
      }
    }
  };
  const checkChoices = (
    owner: string,
    choices: readonly FeatureChoice[],
    progressionIds: ReadonlySet<string>,
  ): void => {
    for (const choice of choices) {
      if (choice.kind === 'skill') {
        for (const skillId of choice.pool.skillIds ?? []) {
          check(owner, 'skill', skillId);
        }
      }
      if (choice.kind === 'options') {
        const optionIds = new Set(choice.options.map(({ id }) => id));
        for (const { prerequisite } of choice.options) {
          if (prerequisite?.optionId !== undefined && !optionIds.has(prerequisite.optionId)) {
            throw new ProfileError(`${owner} references unknown option "${prerequisite.optionId}"`);
          }
        }
      }
      if (
        choice.kind === 'options' &&
        choice.countProgressionId !== null &&
        !progressionIds.has(choice.countProgressionId)
      ) {
        throw new ProfileError(
          `${owner} references unknown progression "${choice.countProgressionId}"`,
        );
      }
    }
  };

  for (const skill of profile.skills) {
    check(`skill "${skill.id}"`, 'ability', skill.ability);
  }
  const checkItem = (owner: string, item: Item): void => {
    checkMoney(owner, item.cost);
    for (const categoryId of item.categories) {
      check(owner, 'category', categoryId);
    }
    for (const { itemId } of item.contents ?? []) {
      check(owner, 'item', itemId);
    }
  };
  for (const item of profile.items) {
    checkItem(`item "${item.id}"`, item);
  }
  for (const weapon of profile.weapons) {
    const owner = `weapon "${weapon.id}"`;
    checkItem(owner, weapon);
    for (const property of weapon.properties) {
      check(owner, 'weaponProperty', property);
    }
    if (weapon.mastery !== null) {
      check(owner, 'weaponMastery', weapon.mastery);
    }
    if (weapon.ammunition !== null) {
      check(owner, 'item', weapon.ammunition);
    }
  }
  for (const armor of profile.armors) {
    checkItem(`armor "${armor.id}"`, armor);
  }
  for (const species of profile.species) {
    const owner = `species "${species.id}"`;
    for (const { spellId } of species.spells) {
      check(owner, 'spell', spellId);
    }
    for (const choice of species.choices) {
      if (choice.kind === 'skill') {
        for (const skillId of choice.skillIds) {
          check(owner, 'skill', skillId);
        }
      }
      if (choice.kind === 'lineage') {
        for (const option of choice.options) {
          for (const { spellId } of option.spells) {
            check(`${owner} lineage "${option.id}"`, 'spell', spellId);
          }
        }
      }
    }
  }
  for (const feat of profile.feats) {
    for (const ability of feat.prerequisite?.abilityScore?.abilities ?? []) {
      check(`feat "${feat.id}"`, 'ability', ability);
    }
  }
  for (const background of profile.backgrounds) {
    const owner = `background "${background.id}"`;
    check(owner, 'feat', background.originFeat);
    if (background.originFeatOption !== null) {
      check(owner, 'class', background.originFeatOption);
    }
    checkReference(owner, background.toolProficiency);
    for (const ability of background.abilityOptions) {
      check(owner, 'ability', ability);
    }
    for (const skill of background.skillProficiencies) {
      check(owner, 'skill', skill);
    }
    checkPackages(owner, background.equipment);
  }
  assertEffects(profile, check);
  for (const characterClass of profile.classes) {
    const owner = `class "${characterClass.id}"`;
    for (const ability of [...characterClass.primaryAbilities, ...characterClass.savingThrows]) {
      check(owner, 'ability', ability);
    }
    if (characterClass.spellcasting) {
      check(owner, 'ability', characterClass.spellcasting.ability);
    }
    for (const skill of characterClass.skillChoices.options) {
      check(owner, 'skill', skill);
    }
    for (const weaponId of characterClass.weaponProficiencies.weaponIds) {
      check(owner, 'weapon', weaponId);
    }
    checkPackages(owner, characterClass.startingEquipment);
    const { granted, choices } = characterClass.toolProficiencies;
    for (const reference of [...granted, ...choices.flatMap((choice) => choice.from)]) {
      checkReference(owner, reference);
    }
    const progressionIds = new Set(characterClass.progression.map((column) => column.id));
    for (const feature of characterClass.features) {
      checkChoices(`${owner} feature "${feature.id}"`, feature.choices, progressionIds);
    }
    for (const subclass of characterClass.subclasses) {
      const subclassOwner = `${owner} subclass "${subclass.id}"`;
      for (const feature of subclass.features) {
        checkChoices(`${subclassOwner} feature "${feature.id}"`, feature.choices, progressionIds);
      }
      const optionIds = new Set<string>();
      for (const { choices } of subclass.features) {
        for (const choice of choices) {
          if (choice.kind === 'options') {
            for (const { id } of choice.options) {
              optionIds.add(id);
            }
          }
        }
      }
      for (const { optionId, spellIds } of subclass.alwaysPreparedSpells) {
        if (optionId !== undefined && !optionIds.has(optionId)) {
          throw new ProfileError(`${subclassOwner} references unknown option "${optionId}"`);
        }
        for (const spellId of spellIds) {
          check(subclassOwner, 'spell', spellId);
        }
      }
    }
  }
  for (const magicItem of profile.magicItems) {
    const owner = `magic item "${magicItem.id}"`;
    check(owner, 'magicItemCategory', magicItem.category);
    check(owner, 'magicItemRarity', magicItem.rarity);
    for (const variant of magicItem.variants) {
      check(`${owner} variant "${variant.id}"`, 'magicItemRarity', variant.rarity);
    }
    for (const itemId of magicItem.base?.itemIds ?? []) {
      check(owner, 'item', itemId);
    }
  }
  for (const poison of profile.poisons) {
    const owner = `poison "${poison.id}"`;
    check(owner, 'poisonType', poison.type);
    checkMoney(owner, poison.cost);
  }
  for (const monster of profile.monsters) {
    const owner = `monster "${monster.id}"`;
    for (const size of monster.sizes) {
      check(owner, 'creatureSize', size);
    }
    if (monster.swarmSize !== null) {
      check(owner, 'creatureSize', monster.swarmSize);
    }
    check(owner, 'creatureType', monster.type);
    for (const speed of monster.speeds) {
      check(owner, 'speedMode', speed.modeId);
    }
    for (const { abilityId } of monster.abilities) {
      check(owner, 'ability', abilityId);
    }
    for (const { skillId } of monster.skills) {
      check(owner, 'skill', skillId);
    }
    for (const modifiers of [
      monster.damageVulnerabilities,
      monster.damageResistances,
      monster.damageImmunities,
    ]) {
      for (const modifier of modifiers) {
        if ('damageTypeId' in modifier) {
          check(owner, 'damageType', modifier.damageTypeId);
        }
      }
    }
    for (const { conditionId } of monster.conditionImmunities) {
      check(owner, 'condition', conditionId);
    }
    for (const { senseId } of monster.senses) {
      check(owner, 'sense', senseId);
    }
    for (const languageId of monster.languages.languageIds) {
      check(owner, 'language', languageId);
    }
  }
  for (const entry of profile.ruleEntries) {
    const owner = `rule entry "${entry.id}"`;
    if (entry.tag !== null) {
      check(owner, 'ruleEntry', entry.tag);
    }
    for (const linkedId of entry.seeAlso) {
      check(owner, 'ruleEntry', linkedId);
    }
  }
  for (const section of profile.ruleSections) {
    if (section.parentId !== null) {
      check(`rule section "${section.id}"`, 'ruleSection', section.parentId);
    }
  }
  for (const spell of profile.spells) {
    check(`spell "${spell.id}"`, 'spellSchool', spell.school);
    for (const classId of spell.classes) {
      check(`spell "${spell.id}"`, 'class', classId);
    }
  }
}

/**
 * Merges profile layers, lowest first. The first layer must be a complete
 * profile; later layers override it. Inputs are never mutated.
 */
export function resolveProfile(layers: readonly ProfileLayer[]): RuleProfile {
  const [base] = layers;
  if (base === undefined) {
    throw new ProfileError('At least one layer (the base profile) is required');
  }
  assertBaseComplete(base);

  const scalars: Record<string, unknown> = {};
  const collections = Object.fromEntries(
    COLLECTION_KEYS.map((key): [string, Entries] => [key, new Map()]),
  );
  for (const [index, layer] of layers.entries()) {
    for (const key of SCALAR_KEYS) {
      if (layer[key] !== undefined) {
        scalars[key] = layer[key];
      }
    }
    for (const key of COLLECTION_KEYS) {
      const operations = layer[key];
      if (operations !== undefined) {
        applyOperations(collections[key] as Entries, operations, `layers[${index}] (${key})`);
      }
    }
  }

  const profile = {
    ...scalars,
    ...Object.fromEntries(
      Object.entries(collections).map(([key, map]) => [key, [...map.values()]]),
    ),
  } as unknown as RuleProfile;
  assertConsistent(profile);
  assertReferences(profile);
  assertGameTables(profile);
  return profile;
}
