// Generated from src/domain/mechanics/srd/srdAdvancement.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AdvancementPolicy } from '../AdvancementPolicy.ts';
import { scoreMaximumOf } from './abilityScores.ts';
import { optionMet } from './featureRequests.ts';
import { srdApplyLevelUp } from './levelUpApply.ts';
import { srdLevelUpOptions } from './levelUpOptions.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { offeredSkillIds } from './skillOffers.ts';
import { srdValidateCreation } from './srdCreation.ts';
import { alwaysPreparedSpellIds } from './subclassSpells.ts';

/** Creation and level up by the rules of the SRD 5.2. */
export const srdAdvancement: AdvancementPolicy = {
  validateCreation: srdValidateCreation,
  levelUpOptions: srdLevelUpOptions,
  applyLevelUp: srdApplyLevelUp,
  offeredSkillIds: (character, profile, choice, definition) =>
    offeredSkillIds(choice, resolveCharacter(character, profile), definition),
  optionMet,
  abilityScoreMaximum: scoreMaximumOf,
  alwaysPreparedSpellIds,
};
