import type { TokenTraits } from '../../board/TokenTraits';
import type { Character } from '../../character/Character';
import type { RuleProfile } from '../../rules/RuleProfile';
import { metersToFeet } from '../../shared/units';
import { resolveCharacter } from './resolveCharacter';
import { srdDerivation } from './srdDerivation';

const DARKVISION_TRAIT = /^darkvision-(\d+)$/;

/** The SRD gives the lineage's farther darkvision in prose only. */
const LINEAGE_DARKVISION: Readonly<Record<string, number>> = { 'elven-lineage-drow': 120 };

/** Medium when the species allows it, else small. */
export function srdTokenTraits(character: Character, profile: RuleProfile): TokenTraits {
  const { species, speciesPicks } = resolveCharacter(character, profile);
  const seen = [
    ...species.traits.map(({ id }) => Number(DARKVISION_TRAIT.exec(id)?.[1] ?? 0)),
    ...speciesPicks.lineageOptionIds.map((id) => LINEAGE_DARKVISION[id] ?? 0),
  ];
  return {
    category: species.sizes.includes('medium') ? 'medium' : 'small',
    speedFeet: metersToFeet(srdDerivation.derive(character, profile).speed),
    darkvisionFeet: Math.max(0, ...seen),
  };
}
