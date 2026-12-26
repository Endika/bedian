// Generated from src/domain/mechanics/srd/srdCombat.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { RAGING } from '../../board/tokenConditions.ts';
import type { AbilityId } from '../../rules/RuleProfile.ts';
import type {
  AttackMode,
  CombatPolicy,
  CombatState,
  InitiativeEntry,
  SaveMode,
  Vital,
} from '../CombatPolicy.ts';

const EXHAUSTION_SPEED_FEET = 5;
/** SRD 5.2.1 "Exhaustion": every d20 roll is reduced by 2 for each level. */
export const EXHAUSTION_ROLL_PENALTY = 2;
const MELEE_FEET = 5;
const DEATH_SAVE_DC = 10;
const DEATH_SAVE_LIMIT = 3;
const REVIVING_NATURAL = 20;
const FUMBLE_NATURAL = 1;

const CANNOT_ACT = ['incapacitated', 'stunned', 'paralyzed', 'unconscious', 'petrified'];
const HOLDS_STILL = ['grappled', 'restrained'];
const ATTACKER_HAMPERED = ['blinded', 'poisoned', 'frightened', 'restrained', 'prone'];
const TARGET_EXPOSED = [
  'blinded',
  'restrained',
  'paralyzed',
  'stunned',
  'unconscious',
  'petrified',
];
const TARGET_HELPLESS = ['paralyzed', 'unconscious'];
const AUTO_FAILED_SAVES = ['paralyzed', 'stunned', 'unconscious', 'petrified'];
/**
 * What a fight does to a creature that is on its feet: the SRD measures nearly all of it in rounds. Poison, petrification,
 * unconsciousness and invisibility outlast the last blow.
 */
const FIGHT_CONDITIONS = [
  RAGING,
  'blinded',
  'charmed',
  'deafened',
  'frightened',
  'grappled',
  'incapacitated',
  'paralyzed',
  'prone',
  'restrained',
  'stunned',
];
const AUTO_FAILED_ABILITIES: readonly AbilityId[] = ['str', 'dex'];

const has = (state: CombatState, ids: readonly string[]): boolean =>
  ids.some((id) => state.conditions.includes(id));

/** Dodging is lost while the creature cannot act or cannot move. */
const dodges = (state: CombatState): boolean =>
  state.dodging && !has(state, [...CANNOT_ACT, ...HOLDS_STILL]);

/** Any advantage and any disadvantage cancel each other, however many there are of each. */
const modeOf = (advantage: boolean, disadvantage: boolean): AttackMode['mode'] => {
  if (advantage === disadvantage) return 'normal';
  return advantage ? 'advantage' : 'disadvantage';
};

const rollPenalty = (state: CombatState): number => 0 - EXHAUSTION_ROLL_PENALTY * state.exhaustion;

const sideRank = (entry: InitiativeEntry): number => (entry.side === 'party' ? 0 : 1);

const settle = (vital: Vital, status: Vital['status']): Vital => ({
  ...vital,
  hitPoints: 0,
  status,
});

/**
 * SRD 5.2.1 combat. Initiative ties go to the higher modifier, then to the party over the foes, then
 * to the number the caller drew. Exhaustion costs 5 feet of speed and 2 on every d20 roll per level.
 * Damage first spends the temporary hit points; a character that drops to 0 is dying, and one that is
 * hit at 0 fails a death save, two on a critical hit. Damage left over that reaches the maximum kills.
 */
export const srdCombat: CombatPolicy = {
  fightConditions: FIGHT_CONDITIONS,

  initiativeSpec(modifier, { surprised }) {
    const dice = surprised ? '2d20kl1' : '1d20';
    return `${dice}${modifier < 0 ? '-' : '+'}${Math.abs(modifier)}`;
  },

  order(entries) {
    return [...entries].sort(
      (a, b) =>
        b.initiative - a.initiative ||
        b.modifier - a.modifier ||
        sideRank(a) - sideRank(b) ||
        b.tiebreak - a.tiebreak,
    );
  },

  allowance({ speedFeet, attacksPerAction }, state) {
    const incapacitated = has(state, CANNOT_ACT);
    const movementFeet = has(state, HOLDS_STILL)
      ? 0
      : Math.max(0, speedFeet - EXHAUSTION_SPEED_FEET * state.exhaustion);
    return {
      movementFeet,
      dashFeet: movementFeet,
      standUpFeet: state.conditions.includes('prone') ? Math.floor(movementFeet / 2) : 0,
      attacksPerAction: incapacitated ? 0 : attacksPerAction,
      canAct: !incapacitated,
      canReact: !incapacitated,
    };
  },

  attackMode(
    attacker,
    target,
    { distanceFeet, ranged, byStrength, longRange, hostileAdjacent },
  ): AttackMode {
    const adjacent = distanceFeet <= MELEE_FEET;
    const targetProne = target.conditions.includes('prone');
    const advantage =
      has(target, TARGET_EXPOSED) ||
      target.reckless === true ||
      (attacker.reckless === true && byStrength === true) ||
      attacker.conditions.includes('invisible') ||
      (targetProne && adjacent);
    const disadvantage =
      has(attacker, ATTACKER_HAMPERED) ||
      target.conditions.includes('invisible') ||
      dodges(target) ||
      (targetProne && !adjacent) ||
      (ranged && hostileAdjacent) ||
      longRange;
    return {
      mode: modeOf(advantage, disadvantage),
      autoCrit: adjacent && has(target, TARGET_HELPLESS),
      penalty: rollPenalty(attacker),
    };
  },

  provokes({ feetBefore, feetAfter, disengaged, walking }, reactor) {
    const { reachFeet, allowance } = reactor;
    if (reachFeet === null || !walking || disengaged || reactor.holding) return false;
    if (!allowance.canAct || !allowance.canReact || reactor.reactionUsed || !reactor.seesMover) {
      return false;
    }
    return feetBefore <= reachFeet && feetAfter > reachFeet;
  },

  attackOutcome(natural, total, armorClass, autoCrit) {
    if (natural === FUMBLE_NATURAL) return 'miss';
    if (natural === REVIVING_NATURAL) return 'critical';
    if (total < armorClass) return 'miss';
    return autoCrit ? 'critical' : 'hit';
  },

  saveMode(target, abilityId, conditionId = null): SaveMode {
    const nimble = abilityId === 'dex';
    return {
      mode: modeOf(
        (nimble && dodges(target)) ||
          target.saveAdvantages?.includes(abilityId) === true ||
          target.conditionSaveAdvantages?.some((id) => id === conditionId) === true,
        nimble && target.conditions.includes('restrained'),
      ),
      autoFail: AUTO_FAILED_ABILITIES.includes(abilityId) && has(target, AUTO_FAILED_SAVES),
      penalty: rollPenalty(target),
    };
  },

  savePasses: (total, dc, { autoFail }) => !autoFail && total >= dc,

  concentrationDc: (damage) => Math.min(30, Math.max(10, Math.floor(damage / 2))),

  afterDefences(amount, damageTypeId, { immunities, resistances, vulnerabilities }) {
    if (immunities.includes(damageTypeId)) return 0;
    const resisted = resistances.includes(damageTypeId) ? Math.floor(amount / 2) : amount;
    return vulnerabilities.includes(damageTypeId) ? resisted * 2 : resisted;
  },

  onDamage(vital, amount, { crit, isCharacter, maxHitPoints }) {
    if (vital.status === 'dead' || amount <= 0) return vital;
    const absorbed = Math.min(vital.temporaryHitPoints, amount);
    const shielded = {
      ...vital,
      temporaryHitPoints: vital.temporaryHitPoints - absorbed,
    };
    const rest = amount - absorbed;
    if (rest === 0) return shielded;
    if (rest - vital.hitPoints >= maxHitPoints) return settle(shielded, 'dead');
    if (rest < vital.hitPoints) return { ...shielded, hitPoints: vital.hitPoints - rest };
    if (!isCharacter) return settle(shielded, 'down');
    if (vital.hitPoints > 0) {
      return {
        ...settle(shielded, 'dying'),
        deathSuccesses: 0,
        deathFailures: 0,
      };
    }
    const deathFailures = Math.min(DEATH_SAVE_LIMIT, vital.deathFailures + (crit ? 2 : 1));
    return {
      ...shielded,
      deathSuccesses: vital.status === 'stable' ? 0 : vital.deathSuccesses,
      deathFailures,
      status: deathFailures === DEATH_SAVE_LIMIT ? 'dead' : 'dying',
    };
  },

  deathSave(vital, total, natural) {
    if (vital.status !== 'dying') return vital;
    if (natural === REVIVING_NATURAL) {
      return {
        ...vital,
        hitPoints: 1,
        deathSuccesses: 0,
        deathFailures: 0,
        status: 'up',
      };
    }
    if (natural !== FUMBLE_NATURAL && total >= DEATH_SAVE_DC) {
      const deathSuccesses = vital.deathSuccesses + 1;
      return {
        ...vital,
        deathSuccesses,
        status: deathSuccesses === DEATH_SAVE_LIMIT ? 'stable' : 'dying',
      };
    }
    const deathFailures = Math.min(
      DEATH_SAVE_LIMIT,
      vital.deathFailures + (natural === FUMBLE_NATURAL ? 2 : 1),
    );
    return {
      ...vital,
      deathFailures,
      status: deathFailures === DEATH_SAVE_LIMIT ? 'dead' : 'dying',
    };
  },

  onHeal(vital, amount, maxHitPoints) {
    if (vital.status === 'dead' || amount <= 0) return vital;
    const hitPoints = Math.min(maxHitPoints, vital.hitPoints + amount);
    return {
      ...vital,
      hitPoints,
      deathSuccesses: 0,
      deathFailures: 0,
      status: 'up',
    };
  },
};
