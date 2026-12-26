// Generated from src/application/character/wizard/spells.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClassSpellLimits } from '../../../domain/character/Advancement.ts';
import { attempt } from '../../../domain/mechanics/srd/attempt.ts';
import {
  type ResolvedCharacter,
  resolveCharacter,
} from '../../../domain/mechanics/srd/resolveCharacter.ts';
import { spellLimits } from '../../../domain/mechanics/srd/spellRules.ts';
import type { FeatChoiceSpec, RuleProfile, Spell } from '../../../domain/rules/RuleProfile.ts';
import { buildCharacter } from './build.ts';
import type { WizardDraft } from './draft.ts';
import type { OriginFeat } from './origin.ts';

export interface ClassSpellOptions {
  readonly limits: ClassSpellLimits;
  readonly cantrips: readonly Spell[];
  readonly spells: readonly Spell[];
}

export interface FeatSpellOptions {
  readonly feat: OriginFeat;
  readonly spec: Extract<FeatChoiceSpec, { kind: 'spells' }>;
  readonly cantrips: readonly Spell[];
  readonly spells: readonly Spell[];
}

export function resolveDraft(draft: WizardDraft, profile: RuleProfile): ResolvedCharacter | null {
  const character = buildCharacter(draft, profile);
  return character === null ? null : attempt(() => resolveCharacter(character, profile)).value;
}

export const listOf = (profile: RuleProfile, classId: string): Spell[] =>
  profile.spells.filter(({ classes }) => classes.includes(classId));

/** First class only; null for one that does not cast. */
export function classSpellOptions(
  resolved: ResolvedCharacter,
  profile: RuleProfile,
): ClassSpellOptions | null {
  const [limits] = spellLimits(resolved).classes;
  if (limits === undefined) return null;
  const list = listOf(profile, limits.classId);
  return {
    limits,
    cantrips: list.filter(({ level }) => level === 0),
    spells: list.filter(({ level }) => level > 0 && level <= limits.maxSpellLevel),
  };
}

/** Null for a feat that picks none; needs its list picked. */
export function featSpellOptions(feat: OriginFeat, profile: RuleProfile): FeatSpellOptions | null {
  const { spec, draft } = feat;
  if (spec === null || spec.kind !== 'spells' || draft.listClassId === null) return null;
  const list = listOf(profile, draft.listClassId);
  return {
    feat,
    spec,
    cantrips: list.filter(({ level }) => level === 0),
    spells: list.filter(({ level }) => level > 0 && level <= spec.spellLevel),
  };
}

export type CantripSource = 'class' | 'background' | 'species';

export function speciesCantripIds(draft: WizardDraft, profile: RuleProfile): string[] {
  const spellIds = profile.species
    .filter(({ id }) => id === draft.speciesId)
    .flatMap((species) => [
      ...species.spells,
      ...species.choices
        .filter((choice) => choice.kind === 'lineage')
        .flatMap((choice) =>
          choice.options
            .filter(({ id }) => id === draft.speciesChoices[choice.id])
            .flatMap(({ spells }) => spells),
        ),
    ])
    .map(({ spellId }) => spellId);
  return spellIds.filter((id) =>
    profile.spells.some((spell) => spell.id === id && spell.level === 0),
  );
}

/** So a pick can warn it repeats one. */
export function cantripsFromOthers(
  draft: WizardDraft,
  profile: RuleProfile,
  asking: CantripSource,
): string[] {
  return [
    ...speciesCantripIds(draft, profile),
    ...(asking === 'class' ? [] : draft.spells.cantripIds),
    ...(asking === 'background' ? [] : draft.backgroundFeat.cantripIds),
    ...(asking === 'species' ? [] : draft.speciesFeat.cantripIds),
  ];
}
