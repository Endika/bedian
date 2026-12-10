import type { AdvancementPolicy } from '../AdvancementPolicy';
import { srdApplyLevelUp } from './levelUpApply';
import { srdLevelUpOptions } from './levelUpOptions';
import { srdValidateCreation } from './srdCreation';

/** Creation and level up by the rules of the SRD 5.2. */
export const srdAdvancement: AdvancementPolicy = {
  validateCreation: srdValidateCreation,
  levelUpOptions: srdLevelUpOptions,
  applyLevelUp: srdApplyLevelUp,
};
