// Generated from src/composition/ruleProfiles.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { srdCombatStats } from '../domain/mechanics/srd/combatStats.ts';
import { srdMaxHitPoints } from '../domain/mechanics/srd/sheetHitPoints.ts';
import { srdCombat } from '../domain/mechanics/srd/srdCombat.ts';
import { srdHomebrew } from '../domain/mechanics/srd/srdHomebrew.ts';
import { srdMovement } from '../domain/mechanics/srd/srdMovement.ts';
import { srdPerception } from '../domain/mechanics/srd/srdPerception.ts';
import { srdVision } from '../domain/mechanics/srd/srdVision.ts';

const SRD = {
  movement: srdMovement,
  vision: srdVision,
  combat: srdCombat,
  perception: srdPerception,
  maxHitPoints: srdMaxHitPoints,
  combatStats: srdCombatStats,
  homebrew: srdHomebrew,
};

// The only rule profile there is plays by the SRD; a profile with house movement or sight adds its case here.
const profileOf = (profileId: string) => (profileId === 'srd-5.2' ? SRD : null);

export function maxHitPointsFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.maxHitPoints;
}

export function combatStatsFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.combatStats;
}

export function movementFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.movement;
}

export function visionFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.vision;
}

export function perceptionFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.perception;
}

export function combatFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.combat;
}

export function homebrewFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.homebrew;
}
