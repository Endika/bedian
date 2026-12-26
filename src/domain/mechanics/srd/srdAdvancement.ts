import type { AdvancementPolicy } from '../AdvancementPolicy';
import { scoreMaximumOf } from './abilityScores';
import { optionMet } from './featureRequests';
import { srdApplyLevelUp } from './levelUpApply';
import { srdLevelUpOptions } from './levelUpOptions';
import { resolveCharacter } from './resolveCharacter';
import { offeredSkillIds } from './skillOffers';
import { srdValidateCreation } from './srdCreation';
import { alwaysPreparedSpellIds } from './subclassSpells';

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
