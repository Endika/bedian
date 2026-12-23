import { srdCombatStats } from '../domain/mechanics/srd/combatStats';
import { srdMaxHitPoints } from '../domain/mechanics/srd/sheetHitPoints';
import { srdCombat } from '../domain/mechanics/srd/srdCombat';
import { srdHomebrew } from '../domain/mechanics/srd/srdHomebrew';
import { srdMovement } from '../domain/mechanics/srd/srdMovement';
import { srdPerception } from '../domain/mechanics/srd/srdPerception';
import { srdVision } from '../domain/mechanics/srd/srdVision';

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
