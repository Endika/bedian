// Generated from src/application/character/wizard/autofill.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { spellOrder } from '../spellOrder.ts';
import { baseScores } from './abilities.ts';
import { classOf, featOf, itemsOfReference } from './catalogue.ts';
import { type ListField, selectionOf } from './changes/classPicks.ts';
import type { SpellList } from './changes/spells.ts';
import { type FeatureChoiceView, featureChoices } from './classChoices.ts';
import type { ByAbility, StepId, WizardDraft, WizardState } from './draft.ts';
import { categoryPicks, chosenPackages, packagesOf } from './equipment.ts';
import {
  backgroundOf,
  listClassesOf,
  originFeats,
  proficientSkills,
  SPECIES_SPELL_ABILITIES,
  speciesGivesSpells,
  speciesOf,
} from './origin.ts';
import { createWizardReducer } from './reducer.ts';
import { classSpellOptions, featSpellOptions, resolveDraft } from './spells.ts';
import type { WizardAction } from './WizardAction.ts';

const STEP: StepId = 'class';

/** The ability among those allowed in which the character scores best, so a spell or a feat uses its strong suit; the first when two tie. */
const strongest = (ids: readonly AbilityId[], scores: ByAbility<number | null>): AbilityId =>
  ids.reduce((best, id) => ((scores[id] as number) > (scores[best] as number) ? id : best));

/** Runs the actions through the wizard's own reducer, so the profile decides what takes effect. */
function run(draft: WizardDraft, profile: RuleProfile, ...actions: WizardAction[]): WizardDraft {
  const reduce = createWizardReducer(profile);
  // Stryker disable next-line ArrayDeclaration: the visited steps only feed the indicator of the wizard, the draft does not depend on them
  const start: WizardState = { draft, cleared: null, step: STEP, visited: [STEP] };
  return actions.reduce(reduce, start).draft;
}

const missing = (held: readonly string[], offered: readonly string[]): string[] =>
  offered.filter((id) => !held.includes(id));

/** Picks, in the order they are offered or the one `order` gives them, as many as the reducer lets the list hold. */
function topUpList(
  draft: WizardDraft,
  profile: RuleProfile,
  field: ListField,
  order: (ids: string[]) => string[] = (ids) => ids,
): WizardDraft {
  const selection = selectionOf(field, draft, profile);
  if (selection === null) return draft;
  return order(missing(draft[field], selection.offered)).reduce(
    (next, id) => run(next, profile, { type: 'toggle', field, id }),
    draft,
  );
}

/** The skills the character is not proficient in yet go first, so the picks add proficiencies. */
const newSkillsFirst =
  (proficient: readonly string[]) =>
  (ids: string[]): string[] => [
    ...ids.filter((id) => !proficient.includes(id)),
    ...ids.filter((id) => proficient.includes(id)),
  ];

function fillSpecies(draft: WizardDraft, profile: RuleProfile): WizardDraft {
  const species = speciesOf(profile, draft.speciesId);
  if (species === null) return draft;
  const taken = backgroundOf(profile, draft.backgroundId)?.originFeat;
  const chosen = species.choices.reduce((next, choice) => {
    const options =
      choice.kind === 'lineage'
        ? choice.options.map(({ id }) => id)
        : choice.kind === 'skill'
          ? choice.skillIds
          : profile.feats
              .filter(
                ({ id, category, choices }) =>
                  category === choice.category && choices === null && id !== taken,
              )
              .map(({ id }) => id);
    return Object.hasOwn(next.speciesChoices, choice.id)
      ? next
      : run(next, profile, {
          type: 'set-species-choice',
          choiceId: choice.id,
          optionId: options[0] as string,
        });
  }, draft);
  return speciesGivesSpells(species, chosen.speciesChoices) && chosen.speciesAbility === null
    ? run(chosen, profile, {
        type: 'set-species-ability',
        abilityId: strongest(
          SPECIES_SPELL_ABILITIES,
          baseScores(chosen, profile),
        ) as (typeof SPECIES_SPELL_ABILITIES)[number],
      })
    : chosen;
}

function fillOriginFeats(start: WizardDraft, profile: RuleProfile): WizardDraft {
  const background = backgroundOf(profile, start.backgroundId);
  return (['background', 'species'] as const).reduce((draft, source) => {
    const spec = originFeats(draft, profile).find((feat) => feat.source === source)?.spec ?? null;
    if (spec === null) return draft;
    if (spec.kind === 'proficiencies') {
      const held = proficientSkills(draft, profile);
      const skills = profile.skills.filter(({ id }) => !held.includes(id));
      // Stryker disable ConditionalExpression,ArrayDeclaration: without a category no tool is offered, and the reducer refuses a tool of none
      const tools =
        spec.toolCategoryId === null
          ? []
          : itemsOfReference(profile, { categoryId: spec.toolCategoryId }).map(({ id }) => id);
      // Stryker restore ConditionalExpression,ArrayDeclaration
      // The reducer takes picks only of what the feat offers and up to its count
      const picks = [
        ...skills.map(({ id }) => ({ field: 'skillIds' as const, id })),
        ...tools.map((id) => ({ field: 'toolIds' as const, id })),
      ];
      return picks.reduce(
        (next, { field, id }) =>
          run(next, profile, { type: 'toggle-feat-pick', source, field, id }),
        draft,
      );
    }
    const lists = listClassesOf(source, spec, background);
    const withFields = run(
      draft,
      profile,
      // Stryker disable next-line StringLiteral: the reducer takes whatever is not 'abilityId' as 'listClassId'
      { type: 'set-feat-field', source, field: 'listClassId', value: lists[0] as string },
      {
        type: 'set-feat-field',
        source,
        field: 'abilityId',
        value: strongest(spec.abilityIds as readonly AbilityId[], baseScores(draft, profile)),
      },
    );
    const own = (d: WizardDraft) => originFeats(d, profile).find((feat) => feat.source === source);
    const options = featSpellOptions(
      own(withFields) as NonNullable<ReturnType<typeof own>>,
      profile,
    ) as NonNullable<ReturnType<typeof featSpellOptions>>;
    const picks = [
      ...spellOrder(options.cantrips).map((id) => ({ field: 'cantripIds' as const, id })),
      ...spellOrder(options.spells).map((id) => ({ field: 'spellIds' as const, id })),
    ];
    return picks.reduce(
      (next, { field, id }) => run(next, profile, { type: 'toggle-feat-pick', source, field, id }),
      withFields,
    );
  }, start);
}

function fillFeatureChoices(start: WizardDraft, profile: RuleProfile): WizardDraft {
  const klass = classOf(profile, start.classId);
  if (klass === null) return start;
  return featureChoices(klass, start, profile).reduce((draft, first) => {
    const count = first.kind === 'options' ? first.count : 1;
    return Array.from({ length: count }).reduce<WizardDraft>((next) => {
      // The choice was listed a step ago and picking an option does not remove it.
      const view = featureChoices(klass, next, profile).find(
        ({ featureId, choiceId }) => featureId === first.featureId && choiceId === first.choiceId,
      ) as FeatureChoiceView;
      const held = (next.featureChoices[first.featureId]?.[first.choiceId] ??
        []) as readonly string[];
      const ids =
        view.kind === 'feat'
          ? [
              ...view.feats.filter(({ id }) => featOf(profile, id).choices === null),
              ...view.alternatives,
            ].map(({ id }) => id)
          : view.options.map(({ id }) => id);
      return run(next, profile, {
        type: 'pick-feature-option',
        featureId: first.featureId,
        choiceId: first.choiceId,
        optionId: missing(held, ids)[0] as string,
      });
    }, draft);
  }, start);
}

function fillEquipment(start: WizardDraft, profile: RuleProfile): WizardDraft {
  const klass = classOf(profile, start.classId);
  const background = backgroundOf(profile, start.backgroundId);
  const withPackages = run(
    start,
    profile,
    ...(start.classPackageId === null && klass !== null
      ? [{ type: 'set-package', which: 'class', id: klass.startingEquipment[0]?.id ?? '' } as const]
      : []),
    ...(start.backgroundPackageId === null && background !== null
      ? [
          {
            type: 'set-package',
            which: 'background',
            id: background.equipment[0]?.id ?? '',
          } as const,
        ]
      : []),
  );
  const picks = categoryPicks(packagesOf(chosenPackages(withPackages, klass, background)), profile);
  return picks
    .filter(({ categoryId }) => !Object.hasOwn(withPackages.categoryItems, categoryId))
    .reduce(
      (draft, { categoryId, options }) =>
        run(draft, profile, {
          type: 'set-category-item',
          categoryId,
          itemId: (options[0] as { id: string }).id,
        }),
      withPackages,
    );
}

function fillSpells(start: WizardDraft, profile: RuleProfile): WizardDraft {
  const available = (draft: WizardDraft, list: SpellList) => {
    const resolved = resolveDraft(draft, profile);
    const options = resolved === null ? null : classSpellOptions(resolved, profile);
    if (options === null) return null;
    const { limits } = options;
    const spells =
      list === 'preparedIds' && limits.spellbook !== null
        ? options.spells.filter(({ id }) => draft.spells.spellbookIds.includes(id))
        : options.spells;
    return {
      pool: list === 'cantripIds' ? options.cantrips : spells,
      max: {
        cantripIds: limits.cantrips,
        preparedIds: limits.prepared,
        spellbookIds: limits.spellbook ?? 0,
      }[list],
    };
  };
  return (['cantripIds', 'spellbookIds', 'preparedIds'] as const).reduce((draft, list) => {
    const first = available(draft, list);
    if (first === null) return draft;
    return Array.from({ length: first.max }).reduce<WizardDraft>((next) => {
      const now = available(next, list) as NonNullable<ReturnType<typeof available>>;
      const id = missing(next.spells[list], spellOrder(now.pool))[0];
      return run(next, profile, { type: 'toggle-spell', list, id: id as string });
    }, draft);
  }, start);
}

/**
 * Completes what a draft still lacks, with the first thing the profile offers for each pick: the
 * languages, the tools, the options of the class and the species, the equipment and the spells. What
 * is already picked is kept, and the wizard's own reducer decides what is allowed, so nothing outside
 * the profile can get in.
 */
export function fillDraft(draft: WizardDraft, profile: RuleProfile): WizardDraft {
  const species = fillSpecies(draft, profile);
  const proficient = proficientSkills(species, profile);
  const skills = topUpList(species, profile, 'skillIds', newSkillsFirst(proficient));
  const expertise = topUpList(skills, profile, 'expertiseSkillIds');
  const tools = topUpList(expertise, profile, 'toolIds');
  const languages = topUpList(tools, profile, 'languageIds');
  const masteries = topUpList(languages, profile, 'masteryIds');
  const featured = fillFeatureChoices(masteries, profile);
  const equipped = fillEquipment(featured, profile);
  return fillSpells(fillOriginFeats(equipped, profile), profile);
}
