// Generated from src/domain/mechanics/srd/spellBoosts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityStats, DerivedStats } from '../../character/DerivedStats.ts';
import type { AbilityId, Spell, SpellEffect } from '../../rules/RuleProfile.ts';
import type { SpellBoost } from '../SheetLayout.ts';
import { ownFeatureIds, type ResolvedCharacter, type ResolvedClass } from './resolveCharacter.ts';

/** `level` is of a class it has, as only its own features ask. */
type Caster = { modifier(id: AbilityId): number; level(classId: string): number };
type Boosts = (
  caster: Caster,
  spell: Pick<Spell, 'id' | 'level' | 'classes' | 'school'>,
  effect: SpellEffect,
) => SpellBoost | false;

const ELDRITCH_BLAST = 'eldritch-blast';
/** 90 m, for a cantrip that reaches 3 m or more. */
const FAR_FEET = 300;
const FAR_FROM_FEET = 10;
/** 10 m for each level. */
const SPEAR_FEET = 30;

const potent =
  (classId: string): Boosts =>
  ({ modifier }, { level, classes }) =>
    level === 0 && classes.includes(classId) && { each: modifier('wis') };

const heals =
  (boost: SpellBoost): Boosts =>
  (_, __, { kind }) =>
    kind === 'heal' && boost;

/** By the feature or the option that changes what a spell rolls or whom it spares. */
const BOOSTS: Readonly<Record<string, readonly Boosts[]>> = {
  'life-disciple-of-life': [heals({ healsMore: true })],
  'life-blessed-healer': [heals({ healsCaster: true })],
  'life-supreme-healing': [heals({ healsWhole: true })],
  'cleric-potent-spellcasting': [potent('cleric')],
  'druid-potent-spellcasting': [
    potent('druid'),
    (caster, { level, classes }, { rangeFeet }) =>
      caster.level('druid') >= 15 &&
      level === 0 &&
      classes.includes('druid') &&
      rangeFeet >= FAR_FROM_FEET && { rangeFeet: FAR_FEET },
  ],
  // The sheet does not say which cantrip was chosen: it is the one everybody takes.
  'agonizing-blast': [({ modifier }, { id }) => id === ELDRITCH_BLAST && { each: modifier('cha') }],
  'eldritch-spear': [
    ({ level }, { id }) => id === ELDRITCH_BLAST && { rangeFeet: SPEAR_FEET * level('warlock') },
  ],
  'evoker-potent-cantrip': [(_, { level }) => level === 0 && { halfOnMiss: true }],
  'evoker-sculpt-spells': [(_, { school }) => school === 'evocation' && { sculpts: true }],
  'evoker-empowered-evocation': [
    ({ modifier }, { school, classes }) =>
      school === 'evocation' && classes.includes('wizard') && { once: modifier('int') },
  ],
};

/** What the features of a character add to the spells the server rolls, by spell. */
export function spellBoosts(
  resolved: ResolvedCharacter,
  { abilities }: Pick<DerivedStats, 'abilities'>,
): Record<string, SpellBoost> {
  const caster: Caster = {
    modifier: (id) => (abilities.find((one) => one.id === id) as AbilityStats).modifier,
    level: (id) =>
      (resolved.classes.find(({ levels }) => levels.classId === id) as ResolvedClass).levels.level,
  };
  const own = ownFeatureIds(resolved).flatMap((id) => BOOSTS[id] ?? []);
  return Object.fromEntries(
    resolved.profile.spells.flatMap((spell) => {
      const { effect } = spell;
      const boosts = effect ? own.flatMap((boost) => boost(caster, spell, effect) || []) : [];
      return boosts.length === 0 ? [] : [[spell.id, Object.assign({}, ...boosts) as SpellBoost]];
    }),
  );
}
