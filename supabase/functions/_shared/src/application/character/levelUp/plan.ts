// Generated from src/application/character/levelUp/plan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ClassAdvancementOption,
  ClassSpellLimits,
  FeatDetails,
  FeatureChoiceRequest,
  LevelUpChoice,
  LevelUpOptions,
  LevelUpResult,
} from '../../../domain/character/Advancement.ts';
import type { Character } from '../../../domain/character/Character.ts';
import { applyLevelUp } from '../../../domain/character/levelUp.ts';
import {
  type MechanicsRegistry,
  standardMechanics,
} from '../../../domain/mechanics/MechanicsRegistry.ts';
import type { CharacterClass, RuleProfile, Spell } from '../../../domain/rules/RuleProfile.ts';
import { listOf } from '../wizard/spells.ts';
import { increaseRule, spentOf } from './increases.ts';
import { type Picks, picksOf, requestsFor, standingPicks } from './requests.ts';
import type { LevelUpState, LevelUpStep } from './state.ts';

export interface LevelUpPlan {
  /** The option of the class picked; null until one is. */
  readonly option: ClassAdvancementOption | null;
  readonly requests: readonly FeatureChoiceRequest[];
  readonly steps: readonly LevelUpStep[];
  /** Whether the weapons the class lets the character master are to be picked again. */
  readonly masteries: boolean;
  /** The spell limits to pick spells against; null when the class has nothing new to pick. */
  readonly spells: ClassSpellLimits | null;
}

const held = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

function spellsToPick(
  option: ClassAdvancementOption,
  character: Character,
): ClassSpellLimits | null {
  const limits = option.spells.classes.find(({ classId }) => classId === option.classId);
  if (limits === undefined) return null;
  const own = held(character.spells.byClass, option.classId);
  const counts =
    own === undefined
      ? { cantrips: 0, prepared: 0, spellbook: 0 }
      : {
          cantrips: own.cantripIds.length,
          prepared: own.preparedIds.length,
          spellbook: own.spellbookIds.length,
        };
  const changed =
    limits.cantrips !== counts.cantrips ||
    limits.prepared !== counts.prepared ||
    (limits.spellbook !== null && limits.spellbook !== counts.spellbook);
  return changed ? limits : null;
}

function asksMasteries(option: ClassAdvancementOption, character: Character): boolean {
  const current = held(character.weaponMasteryIds, option.classId);
  return (
    option.weaponMasteries.count > 0 &&
    (current === undefined || current.length !== option.weaponMasteries.count)
  );
}

const asksMulticlass = ({ multiclass }: ClassAdvancementOption): boolean =>
  multiclass !== null && multiclass.skills.count + multiclass.tools.count > 0;

export function planOf(
  options: LevelUpOptions,
  state: LevelUpState,
  character: Character,
): LevelUpPlan {
  const option = options.classes.find(({ classId }) => classId === state.classId);
  if (option === undefined) {
    return { option: null, requests: [], steps: ['class'], masteries: false, spells: null };
  }
  const requests = requestsFor(option, state.subclassId);
  const masteries = asksMasteries(option, character);
  const spells = spellsToPick(option, character);
  const steps: readonly (LevelUpStep | null)[] = [
    'class',
    'hit-points',
    option.subclasses.length > 0 ? 'subclass' : null,
    requests.length > 0 || asksMulticlass(option) ? 'features' : null,
    masteries ? 'masteries' : null,
    spells === null ? null : 'spells',
    'review',
  ];
  return {
    option,
    requests,
    masteries,
    spells,
    steps: steps.filter((step) => step !== null),
  };
}

const pickedFeatIds = (requests: readonly FeatureChoiceRequest[], picks: Picks): string[] =>
  requests
    .filter(({ choice }) => choice.kind === 'feat')
    .flatMap((request) => picksOf(picks, request))
    .filter((id) => !isAlternative(requests, id));

const isAlternative = (requests: readonly FeatureChoiceRequest[], id: string): boolean =>
  requests.some(
    ({ choice }) => choice.kind === 'feat' && choice.alternatives.some((trait) => trait.id === id),
  );

/** The choice the domain takes: only what the level asks for, with the hit points fixed until a roll is made. */
export function choiceOf(state: LevelUpState, plan: LevelUpPlan): LevelUpChoice {
  const option = plan.option as ClassAdvancementOption;
  const feats = pickedFeatIds(plan.requests, state.picks);
  return {
    classId: option.classId,
    hitPoints: state.hitPoints === null ? { kind: 'fixed' } : state.hitPoints,
    subclassId: option.subclasses.length > 0 ? state.subclassId : null,
    picks: standingPicks(plan.requests, state.picks),
    featDetails: Object.fromEntries(
      Object.entries(state.featDetails).filter(([featId]) => feats.includes(featId)),
    ) as Readonly<Record<string, FeatDetails>>,
    multiclass: option.multiclass === null ? { skillIds: [], toolIds: [] } : state.multiclass,
    weaponMasteries: plan.masteries ? state.weaponMasteries : null,
    spells: state.spells,
    originFeats: null,
    featChoices: null,
    fightingStyleSwaps: [],
  };
}

export function previewLevelUp(
  character: Character,
  state: LevelUpState,
  plan: LevelUpPlan,
  profile: RuleProfile,
): LevelUpResult {
  return applyLevelUp(character, choiceOf(state, plan), profile);
}

function requestReady(
  request: FeatureChoiceRequest,
  state: LevelUpState,
  profile: RuleProfile,
): boolean {
  const picks = picksOf(state.picks, request);
  if (picks.length !== request.count) return false;
  return profile.feats
    .filter(({ id }) => picks.includes(id))
    .map((feat) => ({ feat, rule: increaseRule(feat, profile) }))
    .every(({ feat, rule }) => {
      if (rule === null) return true;
      const details = held(state.featDetails, feat.id);
      return details !== undefined && spentOf(details.abilityIncreases) === rule.total;
    });
}

/** Whether the person has picked everything the step asks, so that the next one may open. */
export function stepReady(
  step: LevelUpStep,
  state: LevelUpState,
  plan: LevelUpPlan,
  profile: RuleProfile,
): boolean {
  const option = plan.option as ClassAdvancementOption;
  switch (step) {
    case 'class':
      return plan.option !== null;
    case 'hit-points':
      return state.hitPoints !== null;
    case 'subclass':
      return state.subclassId !== null;
    case 'features':
      return (
        plan.requests.every((request) => requestReady(request, state, profile)) &&
        (option.multiclass === null ||
          (state.multiclass.skillIds.length === option.multiclass.skills.count &&
            state.multiclass.toolIds.length === option.multiclass.tools.count))
      );
    case 'masteries':
      return state.weaponMasteries.length === option.weaponMasteries.count;
    case 'spells': {
      const limits = plan.spells as ClassSpellLimits;
      const own = held(state.spells.byClass, limits.classId);
      return (
        own !== undefined &&
        own.cantripIds.length === limits.cantrips &&
        own.preparedIds.length === limits.prepared &&
        (limits.spellbook === null || own.spellbookIds.length === limits.spellbook)
      );
    }
    case 'review':
      return true;
  }
}

/** What the subclass gives the character for free at the level, which the picks of spells leave out. */
export function grantedSpellIds(
  character: Character,
  option: ClassAdvancementOption,
  subclassId: string | null,
  picks: Picks,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): string[] {
  const held = character.classes.find(({ classId }) => classId === option.classId);
  const effective =
    option.subclasses.length > 0 || held === undefined ? subclassId : held.subclassId;
  const picked = [character.classFeatureChoices, picks].flatMap((byFeature) =>
    Object.values(byFeature).flatMap((byChoice) => Object.values(byChoice).flat()),
  );
  const definition = profile.classes.filter(({ id }) => id === option.classId)[0] as CharacterClass;
  return mechanics
    .forProfile(profile)
    .advancement.alwaysPreparedSpellIds(definition, effective, option.newLevel, picked);
}

/** The spells a class can pick from at the level, by the list of the class and the levels its slots reach, without those it already has for free. */
export function spellChoicesOf(
  profile: RuleProfile,
  limits: ClassSpellLimits,
  granted: readonly string[],
): { readonly cantrips: readonly Spell[]; readonly spells: readonly Spell[] } {
  const list = listOf(profile, limits.classId).filter(({ id }) => !granted.includes(id));
  return {
    cantrips: list.filter(({ level }) => level === 0),
    spells: list.filter(({ level }) => level > 0 && level <= limits.maxSpellLevel),
  };
}
