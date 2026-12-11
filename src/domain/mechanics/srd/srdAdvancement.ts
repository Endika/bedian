import type { AdvancementPolicy } from '../AdvancementPolicy';
import { scoreMaximumOf } from './abilityScores';
import { optionMet } from './featureRequests';
import { srdApplyLevelUp } from './levelUpApply';
import { srdLevelUpOptions } from './levelUpOptions';
import { resolveCharacter } from './resolveCharacter';
import { offeredSkillIds } from './skillOffers';
import { srdValidateCreation } from './srdCreation';
import { alwaysPreparedSpellIds } from './subclassSpells';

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
