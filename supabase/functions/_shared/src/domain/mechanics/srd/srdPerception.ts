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
 * SRD 5.2.1: passive is 10 plus the bonus, ±5 for advantage or disadvantage; a check on purpose
 * replaces the 10 with the d20. Sight needs a clear line and light; dim is disadvantage. Blinded,
 * incapacitated or unconscious notices nothing; poisoned has disadvantage; each exhaustion level
 * takes 2.
 * Hearing and smell are the table's rule, as the SRD has none: no light needed, a wall or closed
 * door is disadvantage, a deafened creature hears nothing.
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
