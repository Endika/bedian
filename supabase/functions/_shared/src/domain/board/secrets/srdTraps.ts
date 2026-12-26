// Generated from src/domain/board/secrets/srdTraps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Trap } from '../GridMap.ts';

export type SrdTrap = {
  id: string;
  name: string;
  dc: number;
  skillId: string;
  trap: Trap;
};

/**
 * SRD 5.2.1, "Traps", "Example Traps": only those with one saving throw for whoever goes onto them.
 * Left out: Hidden Pit, Spiked Pit, Poisoned Darts, Poisoned Needle and Rolling Stone.
 * - Collapsing Roof: "must succeed on a DC 13 Dexterity saving throw, taking 11 (2d10) Bludgeoning
 * damage on a failed save or half as much damage on a successful one", detected with "a DC 11
 * Wisdom (Perception) check".
 * - Falling Net: "must succeed on a DC 10 Dexterity saving throw or have the Restrained condition
 * until it escapes", detected with "a DC 11 Wisdom (Perception) check".
 * - Fire-Casting Statue: "Each creature in the Cone must succeed on a DC 15 Dexterity saving throw,
 * taking 11 (2d10) Fire damage on a failed save or half as much damage on a successful one", on a
 * pressure plate whose trap "resets at the start of the next turn" and which is found with "a DC 15
 * Wisdom (Perception) check, detecting the pressure plate".
 * The statue's cone is not worked out: whoever goes onto the plate saves.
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
