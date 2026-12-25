// Generated from src/domain/mechanics/srd/classFeatures.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { ClassFeature, ClassFeatureId, FeatureCounter } from '../../character/ClassFeatures.ts';
import { plusDamage } from '../../dice/plainDamage.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import { martialArtsDie } from './martialArts.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { UNARMED_STRIKE_ID } from './weaponAttacks.ts';

/** The level that first gives Action Surge, and the one that gives its second use. */
const SURGE_LEVELS = [2, 17];
/** The level of a rogue from which the bonus action dashes and disengages. */
const CUNNING_LEVEL = 2;
/** The level of a barbarian from which it attacks recklessly. */
const RECKLESS_LEVEL = 2;
/** The level of a bard from which a short rest gives Bardic Inspiration back. */
const FONT_LEVEL = 5;
const INNATE_SORCERIES = 2;
/** The strikes of a Flurry of Blows, and the level of a monk from which it has one more. */
const FLURRY_BLOWS = 2;
const HEIGHTENED_LEVEL = 10;
/** The levels of a cleric that give a die to its Divine Spark: the first one gives the feature. */
const SPARK_LEVELS = [2, 7, 13, 18];
/** The hit points that Lay on Hands holds for each level of paladin, and the ones that curing a poison takes. */
const HANDS_PER_LEVEL = 5;
const CURE_COST = 5;

const FREE_MOVES = ['bonus-dash', 'bonus-disengage'] as const;

const bonus = (id: ClassFeatureId, counter: FeatureCounter | null = null): ClassFeature => ({
  id,
  economy: 'bonus',
  counter,
});

/**
 * What the classes of a character let it do in its turn, and how often between rests. A feature that several classes
 * give is there once, with the most uses that any of them gives.
 */
export function classFeatures(
  character: Character,
  profile: RuleProfile,
  charismaModifier: number,
): ClassFeature[] {
  const resolved = resolveCharacter(character, profile);
  const { classes, bodyArmor } = resolved;
  const features = classes.flatMap(({ levels: { classId, level }, definition }): ClassFeature[] => {
    const inTable = (columnId: string): number =>
      definition.progression.find(({ id }) => id === columnId)?.values[level - 1] ?? 0;
    const counted = (id: string, max: number, onShortRest: number): FeatureCounter => ({
      id,
      max,
      onShortRest,
    });
    const channelDivinity = (): ClassFeature => ({
      id: 'channel-divinity',
      economy: 'action',
      counter: counted('channel-divinity', inTable('channel-divinity'), 1),
    });
    switch (classId) {
      case 'fighter':
        return [
          {
            ...bonus('second-wind', counted('second-wind', inTable('second-wind'), 1)),
            healing: `1d10+${level}`,
          },
          {
            id: 'action-surge',
            economy: 'none',
            counter: counted(
              'action-surge',
              SURGE_LEVELS.filter((from) => level >= from).length,
              SURGE_LEVELS.length,
            ),
          },
        ];
      case 'barbarian':
        return [
          ...(bodyArmor?.category === 'heavy'
            ? []
            : [bonus('rage', counted('rage', inTable('rages'), 1))]),
          ...(level < RECKLESS_LEVEL
            ? []
            : [{ id: 'reckless-attack', economy: 'none', counter: null } as const]),
        ];
      case 'monk': {
        const points = inTable('focus-points');
        const focus = counted('focus', points, points);
        const strike = {
          weaponId: UNARMED_STRIKE_ID,
          times: level < HEIGHTENED_LEVEL ? FLURRY_BLOWS : FLURRY_BLOWS + 1,
        };
        const artful =
          martialArtsDie(resolved) === null
            ? []
            : [{ ...bonus('bonus-strike'), strike: { ...strike, times: 1 } }];
        return points === 0
          ? artful
          : [
              ...artful,
              { ...bonus('flurry-of-blows', focus), strike },
              { id: 'flurry-strike', economy: 'none', counter: null, strike },
              ...FREE_MOVES.map((id) => bonus(id)),
              bonus('patient-defense', focus),
              bonus('step-of-the-wind', focus),
            ];
      }
      case 'rogue':
        return level < CUNNING_LEVEL ? [] : FREE_MOVES.map((id) => bonus(id));
      case 'bard': {
        const dice = Math.max(1, charismaModifier);
        return [
          bonus(
            'bardic-inspiration',
            counted('bardic-inspiration', dice, level < FONT_LEVEL ? 0 : dice),
          ),
        ];
      }
      case 'cleric':
        return [channelDivinity()];
      case 'paladin': {
        const hands = counted('lay-on-hands', HANDS_PER_LEVEL * level, 0);
        return [
          bonus('lay-on-hands', hands),
          { ...bonus('cure-poison', hands), cost: CURE_COST },
          channelDivinity(),
        ];
      }
      case 'druid':
        return [bonus('wild-shape', counted('wild-shape', inTable('wild-shape'), 1))];
      case 'sorcerer':
        return [bonus('innate-sorcery', counted('innate-sorcery', INNATE_SORCERIES, 0))];
      default:
        return [];
    }
  });
  const uses = ({ counter }: ClassFeature) => (counter === null ? 1 : counter.max);
  return features.filter(
    (feature, index) =>
      uses(feature) > 0 &&
      !features.some(
        (other, at) =>
          other.id === feature.id &&
          (uses(other) > uses(feature) || (uses(other) === uses(feature) && at < index)),
      ),
  );
}

/** What the Divine Spark of a cleric rolls, its Wisdom included; none for whoever cannot channel it. */
export function divineSpark(
  character: Character,
  profile: RuleProfile,
  wisdomModifier: number,
): string | undefined {
  const { classes } = resolveCharacter(character, profile);
  const level = classes.find(({ levels }) => levels.classId === 'cleric')?.levels.level ?? 0;
  const dice = SPARK_LEVELS.filter((from) => level >= from).length;
  return dice === 0 ? undefined : plusDamage(`${dice}d8`, wisdomModifier);
}

/** What the tables of the classes of a character say in a column, added up; 0 when none of them has it. */
const inTables = (character: Character, profile: RuleProfile, columnId: string): number =>
  resolveCharacter(character, profile)
    .classes.flatMap(({ levels, definition }) =>
      definition.progression
        .filter(({ id }) => id === columnId)
        .map(({ values }) => values[levels.level - 1] as number),
    )
    .reduce((sum, value) => sum + value, 0);

/** What the rage of a barbarian adds to the damage of an attack made with Strength; 0 for whoever is none. */
export const rageDamage = (character: Character, profile: RuleProfile): number =>
  inTables(character, profile, 'rage-damage');

/** The dice the Sneak Attack of a rogue adds, or none for whoever is none. */
export function sneakAttack(character: Character, profile: RuleProfile): string | undefined {
  const dice = inTables(character, profile, 'sneak-attack');
  return dice === 0 ? undefined : `${dice}d6`;
}
