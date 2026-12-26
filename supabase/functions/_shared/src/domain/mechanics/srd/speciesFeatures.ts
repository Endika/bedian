// Generated from src/domain/mechanics/srd/speciesFeatures.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { ClassFeature, ClassFeatureId, FeatureCounter } from '../../character/ClassFeatures.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import { classFeatures } from './classFeatures.ts';
import { effectsOfKind } from './effects.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { saveDc } from './spellcasting.ts';

/** The character level from which a dragonborn flies and a goliath grows. */
const GROWN_LEVEL = 5;
/** The character levels that give a die to the breath of a dragonborn. */
const BREATH_LEVELS = [1, 5, 11, 17];
const BREATHS = [
  { id: 'breath-cone', shape: 'cone', feet: 15 },
  { id: 'breath-line', shape: 'line', feet: 30 },
] as const;

/** What the ancestry of a goliath adds to a blow that lands. */
const GIANT_BLOWS = {
  'giant-ancestry-fires-burn': {
    id: 'fires-burn',
    blow: { damage: { dice: '1d10', damageTypeId: 'fire' }, conditionId: null },
  },
  'giant-ancestry-frosts-chill': {
    id: 'frosts-chill',
    blow: { damage: { dice: '1d6', damageTypeId: 'cold' }, conditionId: null },
  },
  'giant-ancestry-hills-tumble': {
    id: 'hills-tumble',
    blow: { damage: null, conditionId: 'prone' },
  },
} as const;

/** What the species of a character lets it do in its turn, and how often between rests. */
export function speciesFeatures(
  character: Character,
  profile: RuleProfile,
  constitutionModifier: number,
): ClassFeature[] {
  const resolved = resolveCharacter(character, profile);
  const { species, speciesPicks, totalLevel } = resolved;
  const proficiency = profile.proficiencyBonusByLevel[totalLevel - 1] as number;
  const counted = (id: string, max = proficiency, onShortRest = 0): FeatureCounter => ({
    id,
    max,
    onShortRest,
  });
  const bonus = (id: ClassFeatureId, counter = counted(id)): ClassFeature => ({
    id,
    economy: 'bonus',
    counter,
  });
  const grown = (id: ClassFeatureId): ClassFeature[] =>
    totalLevel < GROWN_LEVEL ? [] : [bonus(id, counted(id, 1))];
  const breaths = (): ClassFeature[] => {
    const dice = BREATH_LEVELS.filter((from) => totalLevel >= from).length;
    const dc = saveDc(proficiency, constitutionModifier);
    const ofLineage = profile.effects
      .filter(({ id }) => speciesPicks.lineageOptionIds.includes(id))
      .flatMap(({ effects }) => effects.map((effect) => ({ effect, level: totalLevel })));
    return effectsOfKind(ofLineage, 'resistance').flatMap(({ effect: { damageTypeId } }) =>
      BREATHS.map(({ id, shape, feet }) => ({
        id,
        economy: 'action',
        counter: counted('breath-weapon'),
        breath: { shape, feet, dc, dice: `${dice}d10`, damageTypeId },
      })),
    );
  };
  const giants = (): ClassFeature[] =>
    speciesPicks.lineageOptionIds.flatMap((option): ClassFeature[] => {
      const counter = counted('giant-ancestry');
      if (option === 'giant-ancestry-clouds-jaunt') return [bonus('clouds-jaunt', counter)];
      if (!(option in GIANT_BLOWS)) return [];
      return [{ ...GIANT_BLOWS[option as keyof typeof GIANT_BLOWS], economy: 'none', counter }];
    });
  switch (species.id) {
    case 'dragonborn':
      return [...breaths(), ...grown('draconic-flight')];
    case 'dwarf':
      return [bonus('stonecunning')];
    case 'goliath':
      return [...giants(), ...grown('large-form')];
    case 'orc':
      return [
        {
          ...bonus('adrenaline-rush', counted('adrenaline-rush', proficiency, proficiency)),
          temporaryHitPoints: proficiency,
        },
      ];
    default:
      return [];
  }
}

/** Everything a character may use in its turn, by its classes and by its species. */
export const turnFeatures = (
  character: Character,
  profile: RuleProfile,
  modifierOf: (ability: 'cha' | 'con') => number,
): ClassFeature[] => [
  ...classFeatures(character, profile, modifierOf('cha')),
  ...speciesFeatures(character, profile, modifierOf('con')),
];
