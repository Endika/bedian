// Generated from src/domain/rules/profileIds.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ProfileError } from './ProfileError.ts';
import type { EquipmentPackage, ItemReference, Money, RuleProfile } from './RuleProfile.ts';

const ids = (...collections: readonly (readonly { readonly id: string }[])[]) =>
  new Set(collections.flat().map(({ id }) => id));

const idsByKind = (profile: RuleProfile) => ({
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
});

type Kind = keyof ReturnType<typeof idsByKind>;

export type ProfileIds = ReturnType<typeof profileIds>;

/** Asks whether what an `owner` names is in the profile, and refuses the profile when it is not. */
export function profileIds(profile: RuleProfile) {
  const known = idsByKind(profile);
  const all = (owner: string, kind: Kind, named: Iterable<string>): void => {
    for (const id of named) {
      if (!known[kind].has(id)) {
        throw new ProfileError(`${owner} references unknown ${kind} "${id}"`);
      }
    }
  };
  const one = (owner: string, kind: Kind, id: string | null): void => {
    if (id !== null) all(owner, kind, [id]);
  };
  const money = (owner: string, cost: Money | null): void => {
    if (cost) one(owner, 'currency', cost.currencyId);
  };
  const reference = (owner: string, item: ItemReference): void =>
    'itemId' in item ? one(owner, 'item', item.itemId) : one(owner, 'category', item.categoryId);
  return {
    one,
    all,
    money,
    reference,
    packages(owner: string, packages: readonly EquipmentPackage[]): void {
      for (const { money: coins, items } of packages) {
        money(owner, coins);
        for (const stack of items) {
          if (!('chosenTool' in stack)) reference(owner, stack);
        }
      }
    },
  };
}
