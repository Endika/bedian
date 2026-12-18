// Generated from src/domain/mechanics/srd/sheetHitPoints.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import { srdDerivation } from './srdDerivation.ts';

/** The most hit points a character has under the SRD, as its sheet derives them. */
export const srdMaxHitPoints = (character: Character, profile: RuleProfile): number =>
  srdDerivation.derive(character, profile).maxHitPoints;
