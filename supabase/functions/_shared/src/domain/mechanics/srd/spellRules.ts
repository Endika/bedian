// Generated from src/domain/mechanics/srd/spellRules.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClassSpellLimits, SpellLimits } from '../../character/Advancement.ts';
import type { CharacterSpells, ClassSpells } from '../../character/Character.ts';
import { issue, issueIf, type ValidationIssue } from '../../character/ValidationIssue.ts';
import type { RuleProfile, Spell } from '../../rules/RuleProfile.ts';
import { repeated } from '../../shared/lists.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';
import { cantripGrants, cantripsKnownBy, casters } from './spellcasting.ts';

const highestLevelWithSlots = (slots: readonly number[]): number =>
  slots.reduce((last, count, index) => (count > 0 ? index + 1 : last), 0);

/**
 * What each casting class of the character lets it have, by its own table, as if it were the only
 * class: its own highest spell level, Pact Magic by its own row. The cantrips are those
 * of `cantripsKnownBy`, so the sheet and the validation count the same.
 */
export function spellLimits(resolved: ResolvedCharacter): SpellLimits {
  const { spellbooks } = resolved.profile.levelAdvancement;
  return {
    classes: casters(resolved).map((caster): ClassSpellLimits => {
      const { classId, level, spellcasting } = caster;
      const book = spellbooks[classId];
      return {
        classId,
        cantrips: cantripsKnownBy(resolved, caster),
        prepared: spellcasting.spellsPrepared[level - 1] as number,
        maxSpellLevel: highestLevelWithSlots(
          spellcasting.spellSlots[level - 1] as readonly number[],
        ),
        spellbook: book === undefined ? null : book.initial + book.perLevel * (level - 1),
      };
    }),
    bonusCantrips: cantripGrants(resolved)
      .filter(({ classId, listClassId }) => classId !== listClassId)
      .map(({ sourceId, listClassId, count }) => ({ sourceId, listClassId, count })),
  };
}

const NO_SPELLS: ClassSpells = { cantripIds: [], preparedIds: [], spellbookIds: [] };

export interface ListRules {
  /** The class whose list the spells must be on. */
  readonly listClassId: string;
  /** The highest spell level allowed; not looked at for a list of cantrips. */
  readonly maxLevel: number;
  readonly cantrips: boolean;
}

/** What is wrong with a list of spells, apart from how many there are: repeats, the list, the kind and the level. */
export function listProblems(
  ids: readonly string[],
  { listClassId, maxLevel, cantrips }: ListRules,
  profile: Pick<RuleProfile, 'spells'>,
): ValidationIssue[] {
  const listed: Spell[] = [...new Set(ids)].flatMap((id) =>
    profile.spells.filter((spell) => spell.id === id),
  );
  return [
    ...repeated(ids).map((id) => issue('spell-duplicate', id)),
    ...listed
      .filter((spell) => !spell.classes.includes(listClassId))
      .map(({ id }) => issue('spell-not-on-class-list', id)),
    ...listed
      .filter((spell) => (spell.level === 0) !== cantrips)
      .map(({ id }) => issue(cantrips ? 'cantrip-not-a-cantrip' : 'prepared-spell-is-cantrip', id)),
    ...listed
      .filter((spell) => !cantrips && spell.level > maxLevel)
      .map(({ id }) => issue('spell-level-too-high', id)),
  ];
}

function classProblems(
  limits: ClassSpellLimits,
  spells: ClassSpells,
  profile: Pick<RuleProfile, 'spells'>,
): ValidationIssue[] {
  const { classId, maxSpellLevel, spellbook } = limits;
  const rules = { listClassId: classId, maxLevel: maxSpellLevel };
  const book = spells.spellbookIds;
  return [
    ...listProblems(spells.cantripIds, { ...rules, cantrips: true }, profile),
    ...issueIf(
      spells.cantripIds.length !== limits.cantrips,
      'cantrip-count-mismatch',
      classId,
      limits.cantrips,
    ),
    ...listProblems(spells.preparedIds, { ...rules, cantrips: false }, profile),
    ...issueIf(
      spells.preparedIds.length !== limits.prepared,
      'prepared-count-mismatch',
      classId,
      limits.prepared,
    ),
    ...(spellbook === null
      ? book.map((id) => issue('spellbook-not-allowed', id))
      : [
          ...listProblems(book, { ...rules, cantrips: false }, profile),
          ...issueIf(book.length !== spellbook, 'spellbook-size-mismatch', classId, spellbook),
          ...spells.preparedIds
            .filter((id) => !book.includes(id))
            .map((id) => issue('prepared-spell-not-in-spellbook', id)),
        ]),
  ];
}

/**
 * Whether the spells are what each casting class allows: its own cantrips, prepared spells and
 * spellbook, from its own list, of a level its slots reach, and the cantrips of other lists
 * that options give.
 */
export function spellIssues(
  spells: CharacterSpells,
  limits: SpellLimits,
  profile: Pick<RuleProfile, 'spells'>,
): ValidationIssue[] {
  const casting = limits.classes.map(({ classId }) => classId);
  const sources = limits.bonusCantrips.map(({ sourceId }) => sourceId);
  return [
    ...Object.keys(spells.byClass)
      .filter((classId) => !casting.includes(classId))
      .map((classId) => issue('spells-not-allowed', classId)),
    ...limits.classes.flatMap((classLimits) => {
      const own = spells.byClass[classLimits.classId];
      return classProblems(classLimits, own === undefined ? NO_SPELLS : own, profile);
    }),
    ...Object.keys(spells.bonusCantripIds)
      .filter((sourceId) => !sources.includes(sourceId))
      .map((sourceId) => issue('spells-not-allowed', sourceId)),
    ...limits.bonusCantrips.flatMap(({ sourceId, listClassId, count }) => {
      const ids = Object.entries(spells.bonusCantripIds)
        .filter(([key]) => key === sourceId)
        .flatMap(([, given]) => given);
      return [
        ...listProblems(ids, { listClassId, maxLevel: 0, cantrips: true }, profile),
        ...issueIf(ids.length !== count, 'bonus-cantrip-count-mismatch', sourceId, count),
      ];
    }),
  ];
}
