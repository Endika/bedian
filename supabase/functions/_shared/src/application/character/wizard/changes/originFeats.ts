// Generated from src/application/character/wizard/changes/originFeats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, FeatChoiceSpec, RuleProfile } from '../../../../domain/rules/RuleProfile.ts';
import { itemsOfReference } from '../catalogue.ts';
import type { FeatDraft, WizardDraft } from '../draft.ts';
import {
  backgroundOf,
  type FeatSource,
  listClassesOf,
  type OriginFeat,
  originFeats,
} from '../origin.ts';
import { featSpellOptions } from '../spells.ts';
import { without } from './without.ts';

export type FeatPickField = 'skillIds' | 'toolIds' | 'cantripIds' | 'spellIds';

const featKey = (source: FeatSource) =>
  source === 'background' ? 'backgroundFeat' : 'speciesFeat';

function setFeat(draft: WizardDraft, source: FeatSource, next: FeatDraft): WizardDraft {
  return { ...draft, [featKey(source)]: next };
}

export function setFeatField(
  draft: WizardDraft,
  source: FeatSource,
  field: 'listClassId' | 'abilityId',
  value: string,
  profile: RuleProfile,
): WizardDraft {
  const feat = originFeats(draft, profile).find((candidate) => candidate.source === source);
  const { spec } = feat ?? { spec: null };
  if (spec === null || spec.kind !== 'spells') return draft;
  const current = draft[featKey(source)];
  if (field === 'abilityId') {
    return spec.abilityIds.includes(value as AbilityId)
      ? setFeat(draft, source, { ...current, abilityId: value as AbilityId })
      : draft;
  }
  const lists = listClassesOf(source, spec, backgroundOf(profile, draft.backgroundId));
  return current.listClassId === value || !lists.includes(value)
    ? draft
    : setFeat(draft, source, { ...current, listClassId: value, cantripIds: [], spellIds: [] });
}

/** Whether the feat offers this id for the field: a spell of its list, or a skill or a tool it allows. */
function featOffers(
  feat: OriginFeat,
  spec: FeatChoiceSpec,
  field: FeatPickField,
  id: string,
  profile: RuleProfile,
): boolean {
  if (spec.kind === 'spells') {
    const options = featSpellOptions(feat, profile);
    const offered =
      field === 'cantripIds'
        ? options?.cantrips
        : field === 'spellIds'
          ? options?.spells
          : undefined;
    return offered?.some((spell) => spell.id === id) ?? false;
  }
  if (field === 'skillIds') return spec.skills && profile.skills.some((skill) => skill.id === id);
  return (
    field === 'toolIds' &&
    // Stryker disable next-line ConditionalExpression: with no category, no item belongs to it and nothing is offered either
    spec.toolCategoryId !== null &&
    itemsOfReference(profile, { categoryId: spec.toolCategoryId }).some((item) => item.id === id)
  );
}

export function toggleFeatPick(
  draft: WizardDraft,
  source: FeatSource,
  field: FeatPickField,
  id: string,
  profile: RuleProfile,
): WizardDraft {
  const feat = originFeats(draft, profile).find((candidate) => candidate.source === source);
  if (feat === undefined || feat.spec === null) return draft;
  const current = draft[featKey(source)];
  if (current[field].includes(id)) {
    return setFeat(draft, source, { ...current, [field]: without(current[field], id) });
  }
  const { spec } = feat;
  const full =
    spec.kind === 'proficiencies'
      ? current.skillIds.length + current.toolIds.length >= spec.count
      : current[field].length >= (field === 'cantripIds' ? spec.cantrips : spec.spells);
  return full || !featOffers(feat, spec, field, id, profile)
    ? draft
    : setFeat(draft, source, { ...current, [field]: [...current[field], id] });
}
