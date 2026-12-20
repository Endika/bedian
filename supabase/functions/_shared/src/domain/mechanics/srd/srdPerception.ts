// Generated from src/domain/mechanics/srd/srdPerception.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Notice, PerceptionPolicy } from '../PerceptionPolicy.ts';

const PASSIVE_BASE = 10;
const PASSIVE_SHIFT = 5;
const EXHAUSTION_PENALTY = 2;
const INERT = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];

const hasAny = (conditions: readonly string[], ids: readonly string[]): boolean =>
  ids.some((id) => conditions.includes(id));

const inert = (conditions: readonly string[]): boolean => hasAny(conditions, INERT);

const notice = (hindered: boolean, conditions: readonly string[], exhaustion: number): Notice => ({
  advantage: false,
  disadvantage: hindered || conditions.includes('poisoned'),
  penalty: 0 - EXHAUSTION_PENALTY * exhaustion,
});

const modifier = (bonus: number, { advantage, disadvantage, penalty }: Notice): number => {
  let shift = 0;
  if (advantage !== disadvantage) shift = advantage ? PASSIVE_SHIFT : 0 - PASSIVE_SHIFT;
  return bonus + shift + penalty;
};

/**
 * SRD 5.2.1 noticing: a passive check is 10 plus the skill bonus, 5 more with advantage and 5 less
 * with disadvantage, which cancel each other. By sight a creature needs a clear line and light it
 * makes out: dim light is a disadvantage and darkness shows nothing. A creature that is blinded,
 * incapacitated or unconscious notices nothing, a poisoned one has disadvantage, and each level of
 * exhaustion takes 2 off. A check made on purpose adds the same to the d20 instead of to the 10. The hidden is noticed within 10 feet, by Perception, and a creature hides with Stealth.
 * Hearing and smell, which the SRD does not rule on, are the table's: they need no light, a wall or a
 * closed door in the way is a disadvantage and not a bar, a deafened creature hears nothing, and
 * everything else is as for sight.
 */
export const srdPerception: PerceptionPolicy = {
  defaultSkillId: 'perception',
  noticeFeet: 10,
  hidingSkillId: 'stealth',

  sight({ light, clearLine, conditions, exhaustion }) {
    if (!clearLine || light === 'dark') return null;
    if (inert(conditions) || hasAny(conditions, ['blinded'])) return null;
    return notice(light === 'dim', conditions, exhaustion);
  },

  hearing({ clearLine, conditions, exhaustion }) {
    if (inert(conditions) || hasAny(conditions, ['deafened'])) return null;
    return notice(!clearLine, conditions, exhaustion);
  },

  smell({ clearLine, conditions, exhaustion }) {
    if (inert(conditions)) return null;
    return notice(!clearLine, conditions, exhaustion);
  },

  passiveScore: (bonus, notice) => PASSIVE_BASE + modifier(bonus, notice),

  searchScore: (natural, bonus, notice) => natural + modifier(bonus, notice),
};
