// Generated from src/application/character/sheet/homebrewDraft.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  HomebrewEffect,
  HomebrewItem,
  HomebrewRoll,
  HomebrewSpent,
  HomebrewUses,
} from '../../../domain/character/Homebrew.ts';
import type { HomebrewMeasure, HomebrewPolicy } from '../../../domain/mechanics/HomebrewPolicy.ts';
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { nameOf } from '../../compendium/format.ts';
import { effectText } from './homebrew.ts';

export const MAX_HOMEBREW_EFFECTS = 6;
export const MAX_HOMEBREW_CHARGES = 20;
export const MAX_HOMEBREW_NAME = 80;
export const MAX_HOMEBREW_TEXT = 300;

/** What a person fills in to make an item. */
export interface HomebrewDraft {
  readonly name: string;
  /** Whether it is made from a spell instead of an item. */
  readonly isSpell: boolean;
  readonly baseItemId: string | null;
  readonly imageAssetId: string | null;
  readonly effects: readonly HomebrewEffect[];
  readonly cost: string;
  readonly uses: HomebrewUses['kind'];
  readonly charges: number;
  readonly whenSpent: HomebrewSpent;
  readonly madeBy: string;
  readonly purpose: string;
}

export const EMPTY_DRAFT: HomebrewDraft = {
  name: '',
  isSpell: false,
  baseItemId: null,
  imageAssetId: null,
  effects: [],
  cost: '',
  uses: 'always',
  charges: 1,
  whenSpent: 'plain',
  madeBy: '',
  purpose: '',
};

export type HomebrewVerdict = {
  readonly kind: 'fits' | 'breaks' | 'judge';
  readonly title: string;
  readonly text: string;
};

type Kind = HomebrewEffect['kind'];
const SPELL_KINDS: readonly Kind[] = ['damage', 'healing', 'words'];
const ITEM_KINDS: readonly Kind[] = ['armor-class', 'healing', 'resistance', 'advantage', 'words'];
const WEAPON_KINDS: readonly Kind[] = ['attack', 'damage', ...ITEM_KINDS];

/** What it can do, by what it is made from: only a weapon changes the attack, and a spell does something when it is cast. */
export function effectKinds(
  { isSpell, baseItemId }: Pick<HomebrewDraft, 'isSpell' | 'baseItemId'>,
  profile: RuleProfile,
): readonly Kind[] {
  if (isSpell) return SPELL_KINDS;
  return profile.weapons.some(({ id }) => id === baseItemId) ? WEAPON_KINDS : ITEM_KINDS;
}

/** The draft made into a spell, or back into an item, without what it did as the other. */
export const withSpell = (draft: HomebrewDraft, isSpell: boolean): HomebrewDraft => ({
  ...draft,
  isSpell,
  baseItemId: null,
  effects: [],
  uses: EMPTY_DRAFT.uses,
});

/** The text as it is kept, or null for one that says nothing or too much. */
export function effectWords(text: string): string | null {
  const words = text.trim();
  return words === '' || words.length > MAX_HOMEBREW_TEXT ? null : words;
}

/** The amounts offered for extra damage and for healing, from the smallest. */
export const DAMAGE_DICE = ['1d4', '1d6', '1d8', '1d10', '2d6', '3d6', '4d6'] as const;
export const HEALING_DICE = ['1d4', '1d8', '2d4+2', '4d4+4', '8d4+8'] as const;

/** Every roll an item can give advantage on, with the text it is chosen by. */
export const advantageChoices = (
  profile: RuleProfile,
): readonly { readonly id: string; readonly label: string; readonly on: HomebrewRoll }[] =>
  [
    ...profile.skills.map(({ id }): HomebrewRoll => ({ kind: 'skill', skillId: id })),
    ...profile.abilities.map(({ id }): HomebrewRoll => ({ kind: 'ability', abilityId: id })),
    ...profile.abilities.map(({ id }): HomebrewRoll => ({ kind: 'save', abilityId: id })),
  ].map((on) => {
    const label = effectText({ kind: 'advantage', on }, profile);
    return { id: label, label, on };
  });

/** Adds an effect to the end, unless the item does the same already. */
export const withEffect = (
  draft: HomebrewDraft,
  effect: HomebrewEffect,
  profile: RuleProfile,
): HomebrewDraft =>
  draft.effects.some((known) => effectText(known, profile) === effectText(effect, profile))
    ? draft
    : { ...draft, effects: [...draft.effects, effect] };

/** What is still to be filled in before the item can be made, as a person reads it. */
export function draftProblems(draft: HomebrewDraft, profile: RuleProfile): readonly string[] {
  const problems: readonly (readonly [boolean, string])[] = [
    [draft.name.trim() === '', 'Ponle un nombre.'],
    [
      draft.baseItemId === null,
      draft.isSpell ? 'Elige de qué conjuro parte.' : 'Elige de qué objeto parte.',
    ],
    [draft.effects.length === 0, 'Añade al menos un efecto.'],
    [
      draft.baseItemId !== null &&
        draft.effects.some(({ kind }) => !effectKinds(draft, profile).includes(kind)),
      'Los efectos sobre el ataque o el daño piden partir de un arma.',
    ],
    [draft.madeBy.trim() === '', 'Di quién lo creó.'],
  ];
  return problems.filter(([failed]) => failed).map(([, text]) => text);
}

function usesOf({ uses, charges, whenSpent }: HomebrewDraft): HomebrewUses {
  if (uses === 'always') return { kind: 'always' };
  if (uses === 'daily') return { kind: 'daily', spent: false };
  return { kind: 'charges', maximum: charges, left: charges, whenSpent };
}

const baseOf = ({
  baseItemId,
  isSpell,
}: {
  readonly baseItemId: string;
  readonly isSpell: boolean;
}): Pick<HomebrewItem, 'baseItemId' | 'baseKind'> =>
  isSpell ? { baseItemId, baseKind: 'spell' } : { baseItemId };

const measureOf = (
  draft: HomebrewDraft,
  profile: RuleProfile,
  policy: HomebrewPolicy,
  level: number,
): HomebrewMeasure =>
  policy.measure(
    {
      ...baseOf({ ...draft, baseItemId: draft.baseItemId ?? '' }),
      effects: draft.effects,
      uses: usesOf(draft),
    },
    level,
    profile,
  );

const breaks = ({ total, allowance }: HomebrewMeasure): boolean => total > allowance;

/** The effect that weighs the most, with its weight; null when none can be weighed. */
function heaviest(draft: HomebrewDraft, { weights }: HomebrewMeasure) {
  return draft.effects
    .flatMap((effect, index) => {
      const weight = weights[index];
      return weight ? [{ effect, ...weight }] : [];
    })
    .reduce<{ effect: HomebrewEffect; points: number; likeId: string | null } | null>(
      (top, next) => (top === null || next.points > top.points ? next : top),
      null,
    );
}

const ANYWAY =
  'Puedes crearlo igual: llevará la marca «Fuera de reglas» y cada mesa decidirá si lo acepta.';
const WORDS_NOTE = 'Lo escrito con palabras lo valora el máster.';

const isWorded = ({ effects }: HomebrewDraft): boolean =>
  effects.some(({ kind }) => kind === 'words');

/** A spell is told by the level it is worth, which is how the rules tell one from another. */
function spellVerdict(
  draft: HomebrewDraft,
  measure: HomebrewMeasure,
  level: number,
): HomebrewVerdict {
  const { total, allowance } = measure;
  const worth = total === 0 ? 'Vale como un truco' : `Vale como un conjuro de nivel ${total}`;
  const text = `${worth}, y a nivel ${level} se lanzan como mucho de nivel ${allowance}.`;
  return breaks(measure)
    ? { kind: 'breaks', title: 'Rompe el juego', text: `${text} ${ANYWAY}` }
    : {
        kind: 'fits',
        title: 'Cabe en las reglas',
        text: isWorded(draft) ? `${text} ${WORDS_NOTE}` : text,
      };
}

/** Says whether an item is within the rules for a level, and what it is most like; null while it does nothing. */
export function homebrewVerdict(
  draft: HomebrewDraft,
  profile: RuleProfile,
  policy: HomebrewPolicy,
  level: number,
): HomebrewVerdict | null {
  if (draft.effects.length === 0) return null;
  const measure = measureOf(draft, profile, policy, level);
  if (draft.isSpell) return draft.baseItemId === null ? null : spellVerdict(draft, measure, level);
  const top = heaviest(draft, measure);
  if (top === null) {
    return {
      kind: 'judge',
      title: 'Lo valora el máster',
      text: 'Un efecto escrito con palabras no se puede medir: decide quien dirija la mesa.',
    };
  }
  const like = top.likeId === null ? null : `«${nameOf(profile.magicItems, top.likeId)}»`;
  if (breaks(measure)) {
    const alone = top.points > measure.allowance;
    const why = alone
      ? `«${effectText(top.effect, profile)}» es demasiado por sí solo`
      : 'Lo que hace, todo junto, es demasiado';
    return {
      kind: 'breaks',
      title: 'Rompe el juego',
      text: `${why} para el nivel ${level}. ${ANYWAY}`,
    };
  }
  const worded = isWorded(draft);
  return {
    kind: 'fits',
    title: 'Cabe en las reglas',
    text: [
      like === null ? null : `Lo más parecido en las reglas es ${like}.`,
      worded ? WORDS_NOTE : null,
    ]
      .filter((text) => text !== null)
      .join(' '),
  };
}

/** The item a draft without problems makes, brought from before Bedian. */
export function homebrewFrom(
  draft: HomebrewDraft & { readonly baseItemId: string },
  profile: RuleProfile,
  policy: HomebrewPolicy,
  level: number,
  { id, today, origin }: Pick<HomebrewItem, 'id' | 'origin'> & { readonly today: string },
): HomebrewItem {
  return {
    id,
    name: draft.name.trim(),
    ...baseOf(draft),
    ...(draft.imageAssetId === null ? {} : { imageAssetId: draft.imageAssetId }),
    equipped: false,
    effects: draft.effects,
    cost: draft.cost.trim(),
    uses: usesOf(draft),
    origin,
    madeBy: draft.madeBy.trim(),
    madeOn: today,
    purpose: draft.purpose.trim(),
    offRules: breaks(measureOf(draft, profile, policy, level)),
  };
}
