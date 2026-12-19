// Generated from src/domain/mechanics/srd/srdPerception.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { PerceptionPolicy } from '../PerceptionPolicy.ts';

const PASSIVE_BASE = 10;
const PASSIVE_SHIFT = 5;
const EXHAUSTION_PENALTY = 2;
const BLIND_TO_THE_HIDDEN = [
  'blinded',
  'incapacitated',
  'paralyzed',
  'petrified',
  'stunned',
  'unconscious',
];

/**
 * SRD 5.2.1 noticing: a passive check is 10 plus the skill bonus, 5 more with advantage and 5 less
 * with disadvantage, which cancel each other. By sight a creature needs a clear line and light it
 * makes out: dim light is a disadvantage and darkness shows nothing. A creature that is blinded,
 * incapacitated or unconscious notices nothing, a poisoned one has disadvantage, and each level of
 * exhaustion takes 2 off. The hidden is noticed within 10 feet, by Perception.
 */
export const srdPerception: PerceptionPolicy = {
  defaultSkillId: 'perception',
  noticeFeet: 10,

  sight({ light, clearLine, conditions, exhaustion }) {
    if (!clearLine || light === 'dark') return null;
    if (BLIND_TO_THE_HIDDEN.some((id) => conditions.includes(id))) return null;
    return {
      advantage: false,
      disadvantage: light === 'dim' || conditions.includes('poisoned'),
      penalty: 0 - EXHAUSTION_PENALTY * exhaustion,
    };
  },

  passiveScore(bonus, { advantage, disadvantage, penalty }) {
    let shift = 0;
    if (advantage !== disadvantage) shift = advantage ? PASSIVE_SHIFT : 0 - PASSIVE_SHIFT;
    return PASSIVE_BASE + bonus + shift + penalty;
  },
};
