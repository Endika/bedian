// Generated from src/application/character/wizard/classChoices.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FeatureChoiceRequest } from '../../../domain/character/Advancement.ts';
import { choiceRequests, optionMet, picksFor } from '../../../domain/mechanics/srd/featureRequests.ts';
import { masteryOffer } from '../../../domain/mechanics/srd/weaponMasteries.ts';
import type {
  CharacterClass,
  FeatureOption,
  RuleProfile,
  Trait,
} from '../../../domain/rules/RuleProfile.ts';
import { sum } from '../../../domain/shared/lists.ts';
import { itemsOfReference } from './catalogue.ts';
import type { WizardDraft } from './draft.ts';

type Choice<K extends FeatureChoiceRequest['choice']['kind']> = FeatureChoiceRequest & {
  readonly choice: Extract<FeatureChoiceRequest['choice'], { kind: K }>;
};

const isKind =
  <K extends FeatureChoiceRequest['choice']['kind']>(kind: K) =>
  (request: FeatureChoiceRequest): request is Choice<K> =>
    request.choice.kind === kind;

/** What the features of level 1 of the class ask the character to pick. */
export function levelOneRequests(klass: CharacterClass): FeatureChoiceRequest[] {
  return choiceRequests(klass.features, klass, 1);
}

export interface Selection {
  readonly max: number;
  readonly offered: readonly string[];
}

/** A choice of the class features the wizard asks in its own step: an option or a feat. */
export type FeatureChoiceView =
  | {
      readonly kind: 'options';
      readonly featureId: string;
      readonly choiceId: string;
      readonly count: number;
      readonly options: readonly FeatureOption[];
    }
  | {
      readonly kind: 'feat';
      readonly featureId: string;
      readonly choiceId: string;
      readonly feats: readonly {
        readonly id: string;
        readonly name: string;
        readonly description: string;
      }[];
      readonly alternatives: readonly Trait[];
    };

export function featureChoices(
  klass: CharacterClass,
  draft: WizardDraft,
  profile: RuleProfile,
): FeatureChoiceView[] {
  return levelOneRequests(klass).flatMap((request): FeatureChoiceView[] => {
    const { choice, featureId } = request;
    if (choice.kind === 'options') {
      const picked = picksFor(draft.featureChoices, request);
      return [
        {
          kind: 'options',
          featureId,
          choiceId: choice.id,
          count: request.count,
          options: choice.options.filter((option) => optionMet(option, 1, picked)),
        },
      ];
    }
    if (choice.kind === 'feat') {
      return [
        {
          kind: 'feat',
          featureId,
          choiceId: choice.id,
          feats: profile.feats.filter(({ category }) => category === choice.category),
          alternatives: choice.alternatives,
        },
      ];
    }
    return [];
  });
}

/** The skills the class gives to pick, with the picks its level 1 features add from any skill. */
export function skillSelection(klass: CharacterClass, profile: RuleProfile): Selection {
  const extra = levelOneRequests(klass)
    .filter(isKind('skill'))
    .filter(({ choice }) => choice.pool.source !== 'proficient');
  return {
    max: klass.skillChoices.count + sum(extra.map(({ count }) => count)),
    offered: [
      ...klass.skillChoices.options,
      ...extra.flatMap(({ choice }) =>
        choice.pool.source === 'any'
          ? profile.skills
              .map(({ id }) => id)
              .filter((id) => !klass.skillChoices.options.includes(id))
          : [],
      ),
    ],
  };
}

/** The expertise the level 1 features give: how many, and in which skills if they narrow them. */
export function expertiseSelection(
  klass: CharacterClass,
  proficient: readonly string[],
): Selection {
  const asked = levelOneRequests(klass)
    .filter(isKind('skill'))
    .filter(({ choice }) => choice.pool.source === 'proficient');
  return {
    max: sum(asked.map(({ count }) => count)),
    offered: proficient.filter((id) =>
      asked.some(
        ({ choice }) => choice.pool.skillIds === null || choice.pool.skillIds.includes(id),
      ),
    ),
  };
}

export function toolSelection(klass: CharacterClass, profile: RuleProfile): Selection {
  const { choices } = klass.toolProficiencies;
  const offered = choices.flatMap(({ from }) =>
    from.flatMap((reference) => itemsOfReference(profile, reference).map(({ id }) => id)),
  );
  return { max: sum(choices.map(({ count }) => count)), offered: [...new Set(offered)] };
}

/** The tools of a category that the background gives instead of a given one; null when it gives a given tool. */
export function backgroundToolOptions(
  toolProficiency: RuleProfile['backgrounds'][number]['toolProficiency'],
  profile: RuleProfile,
): readonly string[] | null {
  return 'categoryId' in toolProficiency
    ? itemsOfReference(profile, toolProficiency).map(({ id }) => id)
    : null;
}

export interface LanguageSelection extends Selection {
  /** How many may be outside the standard table, as the level 1 features allow. */
  readonly outsideTable: number;
  readonly table: readonly string[];
}

export function languageSelection(
  klass: CharacterClass | null,
  profile: RuleProfile,
): LanguageSelection {
  const { standard } = profile.languageTables;
  const extra =
    klass === null
      ? 0
      : sum(
          levelOneRequests(klass)
            .filter(isKind('language'))
            .map(({ count }) => count),
        );
  const table = [...new Set(standard.rows.map(({ languageId }) => languageId))].filter(
    (id) => id !== standard.knownByAllId,
  );
  return {
    max: standard.chosenCount + extra,
    outsideTable: extra,
    table,
    offered:
      extra > 0
        ? profile.languages.map(({ id }) => id).filter((id) => id !== standard.knownByAllId)
        : table,
  };
}

export function masterySelection(klass: CharacterClass, profile: RuleProfile): Selection {
  const { count, weaponIds } = masteryOffer(profile, klass, 1);
  return { max: count, offered: weaponIds };
}

/** What was picked for a choice of a class feature, when it is a single pick; null while nothing is. */
export const pickedOption = (
  draft: WizardDraft,
  featureId: string,
  choiceId: string,
): string | null => {
  const picks = Object.hasOwn(draft.featureChoices, featureId)
    ? (draft.featureChoices[featureId] as Readonly<Record<string, readonly string[]>>)
    : {};
  return Object.hasOwn(picks, choiceId)
    ? ((picks[choiceId] as readonly string[])[0] as string)
    : null;
};
