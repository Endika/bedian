import type { Spell, SpellEffect } from '../../rules/RuleProfile';
import { featuresOf, type ResolvedCharacter } from './resolveCharacter';

type Alters = (spell: Spell, effect: SpellEffect) => boolean;

const harmfulCantripOf =
  (classId: string): Alters =>
  ({ level, classes }) =>
    level === 0 && classes.includes(classId);

const evocation: Alters = ({ school }) => school === 'evocation';

const DRAGON_DAMAGE = ['acid', 'cold', 'fire', 'lightning', 'poison'];

const dragonDamage = (_: Spell, { damageTypeId }: { kind: string; damageTypeId?: string }) =>
  DRAGON_DAMAGE.some((id) => id === damageTypeId);

/** By the feature or the option that changes what a spell rolls or whom it spares. */
const ALTERS: Readonly<Record<string, Alters>> = {
  'life-disciple-of-life': (_, { kind }) => kind === 'heal',
  'cleric-potent-spellcasting': harmfulCantripOf('cleric'),
  'druid-potent-spellcasting': harmfulCantripOf('druid'),
  'agonizing-blast': harmfulCantripOf('warlock'),
  'eldritch-spear': harmfulCantripOf('warlock'),
  'draconic-sorcery-elemental-affinity': dragonDamage,
  'evoker-potent-cantrip': harmfulCantripOf('wizard'),
  'evoker-sculpt-spells': evocation,
  'evoker-empowered-evocation': evocation,
};

/** Spells the server knows how to roll, but not as this character casts them. */
export function alteredSpellIds({ classes, featureOptions, profile }: ResolvedCharacter): string[] {
  const own = [
    ...classes.flatMap((one) =>
      featuresOf(one)
        .filter(({ level }) => level <= one.levels.level)
        .map(({ id }) => id),
    ),
    ...featureOptions.map(({ option }) => option.id),
  ].flatMap((id) => ALTERS[id] ?? []);
  return profile.spells
    .filter((spell) => {
      const { effect } = spell;
      return effect !== undefined && own.some((alters) => alters(spell, effect));
    })
    .map(({ id }) => id);
}
