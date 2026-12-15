// Generated from src/application/character/wizard/books.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import type { EquipmentBook } from '../../compendium/CompendiumRepository.ts';

/** The equipment of the profile as the compendium texts read it, to describe packages and items the same way. */
export const equipmentBookOf = (profile: RuleProfile): EquipmentBook => ({
  items: profile.items,
  weapons: profile.weapons,
  armors: profile.armors,
  categories: profile.itemCategories,
  properties: profile.weaponProperties,
  masteries: profile.weaponMasteries,
  poisons: profile.poisons,
  poisonTypes: profile.poisonTypes,
  currencies: profile.currencies,
  damageTypes: profile.damageTypes,
});
