// Generated from src/domain/board/secrets/srdTraps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Trap } from '../GridMap.ts';

/** A trap of the SRD that goes off when a creature walks onto it, as a zone is filled in with it. */
export type SrdTrap = {
  id: string;
  name: string;
  /** What the zone is told to be noticed with: the difficulty and the skill of the check that the SRD asks to detect it. */
  dc: number;
  skillId: string;
  trap: Trap;
};

/**
 * The traps of the SRD (5.2.1, "Traps", "Example Traps") that have one saving throw for the creature that goes onto
 * them and need nothing else to be played. The ones that do not are left out: Hidden Pit and Spiked Pit ("causing the
 * creature to fall into the pit") have no saving throw, Poisoned Darts has "1d3 darts, taking 3 (1d6) Poison damage per
 * dart" and a Poisoned Needle opens with a lock, and Rolling Stone is a stone that rolls from turn to turn.
 *
 * - Collapsing Roof: "must succeed on a DC 13 Dexterity saving throw, taking 11 (2d10) Bludgeoning damage on a failed
 *   save or half as much damage on a successful one", detected with "a DC 11 Wisdom (Perception) check".
 * - Falling Net: "must succeed on a DC 10 Dexterity saving throw or have the Restrained condition until it escapes",
 *   detected with "a DC 11 Wisdom (Perception) check".
 * - Fire-Casting Statue: "Each creature in the Cone must succeed on a DC 15 Dexterity saving throw, taking 11 (2d10) Fire
 *   damage on a failed save or half as much damage on a successful one", on a pressure plate whose trap "resets at the
 *   start of the next turn" and which is found with "a DC 15 Wisdom (Perception) check, detecting the pressure plate".
 *
 * The area of the statue (a cone) is not worked out: the creature that goes onto the plate is the one that saves.
 */
export const SRD_TRAPS: readonly SrdTrap[] = [
  {
    id: 'collapsing-roof',
    name: 'Techo que se derrumba',
    dc: 11,
    skillId: 'perception',
    trap: {
      abilityId: 'dex',
      dc: 13,
      damage: '2d10',
      damageTypeId: 'bludgeoning',
      halfOnSuccess: true,
      conditionId: null,
      rearms: false,
    },
  },
  {
    id: 'falling-net',
    name: 'Red que cae',
    dc: 11,
    skillId: 'perception',
    trap: {
      abilityId: 'dex',
      dc: 10,
      damage: null,
      damageTypeId: null,
      halfOnSuccess: false,
      conditionId: 'restrained',
      rearms: false,
    },
  },
  {
    id: 'fire-casting-statue',
    name: 'Estatua que escupe fuego',
    dc: 15,
    skillId: 'perception',
    trap: {
      abilityId: 'dex',
      dc: 15,
      damage: '2d10',
      damageTypeId: 'fire',
      halfOnSuccess: true,
      conditionId: null,
      rearms: true,
    },
  },
];
