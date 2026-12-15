// Generated from src/domain/mechanics/srd/tokenTraits.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TokenTraits } from '../../board/TokenTraits.ts';
import type { Character } from '../../character/Character.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { srdDerivation } from './srdDerivation.ts';

const DARKVISION_TRAIT = /^darkvision-(\d+)$/;

/** The lineages that see farther in the dark than their species: the SRD gives the rule in prose only. */
const LINEAGE_DARKVISION: Readonly<Record<string, number>> = { 'elven-lineage-drow': 120 };

const METRES_PER_FIVE_FEET = 1.5;

/** Speed is kept in metres on the sheet and in feet on the board, five feet to a cell and a cell to 1.5 m. */
const toFeet = (metres: number): number => Math.round(metres / METRES_PER_FIVE_FEET) * 5;

/**
 * The traits of a character's token under the SRD: medium when its species allows it and small otherwise, the speed
 * the sheet derives and the farthest darkvision its species and lineage give.
 */
export function srdTokenTraits(character: Character, profile: RuleProfile): TokenTraits {
  const { species, speciesPicks } = resolveCharacter(character, profile);
  const seen = [
    ...species.traits.map(({ id }) => Number(DARKVISION_TRAIT.exec(id)?.[1] ?? 0)),
    ...speciesPicks.lineageOptionIds.map((id) => LINEAGE_DARKVISION[id] ?? 0),
  ];
  return {
    category: species.sizes.includes('medium') ? 'medium' : 'small',
    speedFeet: toFeet(srdDerivation.derive(character, profile).speed),
    darkvisionFeet: Math.max(0, ...seen),
  };
}
