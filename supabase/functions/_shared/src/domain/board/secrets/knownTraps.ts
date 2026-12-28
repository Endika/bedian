// Generated from src/domain/board/secrets/knownTraps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { SRD_TRAPS, type SrdTrap } from './srdTraps.ts';

/** Ours: the SRD has no trap that bursts. */
const BURSTING_RUNE: SrdTrap = {
  id: 'bursting-rune',
  name: 'Runa que estalla',
  dc: 13,
  skillId: 'perception',
  trap: {
    abilityId: 'dex',
    dc: 13,
    damage: '2d6',
    damageTypeId: 'fire',
    halfOnSuccess: true,
    conditionId: null,
    rearms: false,
    burstFeet: 10,
  },
};

export const KNOWN_TRAPS: readonly SrdTrap[] = [...SRD_TRAPS, BURSTING_RUNE];
