import type {
  ClassFeature,
  FeatCategory,
  FeatureChoice,
  FeatureOption,
  OptionGrants,
  OptionPrerequisite,
  Subclass,
  Trait,
} from '../../../domain/rules/RuleProfile.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawClass, RawFeature } from './raw.ts';

/** Features up to this class level carry their Spanish text; later ones only name and level. */
const FULL_TEXT_MAX_LEVEL = 5;

type ChoiceSpec =
  | Extract<FeatureChoice, { kind: 'skill' | 'language' }>
  | {
      readonly kind: 'feat';
      readonly id: string;
      readonly category: FeatCategory;
      readonly alternativeIds: readonly string[];
    }
  | {
      readonly kind: 'options';
      readonly id: string;
      readonly count: number;
      readonly countProgressionId: string | null;
      readonly optionIds: readonly string[];
    };

const PROFICIENT = { source: 'proficient', skillIds: null } as const;

const fightingStyle = (...alternativeIds: string[]): ChoiceSpec[] => [
  { kind: 'feat', id: 'style', category: 'fighting-style', alternativeIds },
];

const pickOne = (id: string, ...optionIds: string[]): ChoiceSpec[] => [
  { kind: 'options', id, count: 1, countProgressionId: null, optionIds },
];

/**
 * The picks a feature gives, by feature id. The 5e-bits data does not model them; they follow
 * the Spanish SRD text of each feature. Weapon Mastery is not here: its number of weapons is
 * the class table, `weaponMasteryByLevel`.
 */
const CHOICES: Readonly<Record<string, readonly ChoiceSpec[]>> = {
  'barbarian-primal-knowledge': [
    { kind: 'skill', id: 'skill', count: 1, pool: { source: 'class-skills', skillIds: null } },
  ],
  'rogue-thieves-cant': [{ kind: 'language', id: 'language', count: 1 }],
  'bard-expertise': [{ kind: 'skill', id: 'expertise', count: 2, pool: PROFICIENT }],
  'rogue-expertise': [{ kind: 'skill', id: 'expertise', count: 2, pool: PROFICIENT }],
  'ranger-deft-explorer': [
    { kind: 'skill', id: 'expertise', count: 1, pool: PROFICIENT },
    { kind: 'language', id: 'languages', count: 2 },
  ],
  'wizard-scholar': [
    {
      kind: 'skill',
      id: 'expertise',
      count: 1,
      pool: {
        source: 'proficient',
        skillIds: ['arcana', 'history', 'investigation', 'medicine', 'nature', 'religion'],
      },
    },
  ],
  'lore-bonus-proficiencies': [
    { kind: 'skill', id: 'skills', count: 3, pool: { source: 'any', skillIds: null } },
  ],
  'cleric-divine-order': pickOne('order', 'protector', 'thaumaturge'),
  'druid-primal-order': pickOne('order', 'magician', 'warden'),
  'hunter-hunters-prey': pickOne('prey', 'colossus-slayer', 'horde-breaker'),
  'fighter-fighting-style': fightingStyle(),
  'paladin-fighting-style': fightingStyle('blessed-warrior'),
  'ranger-fighting-style': fightingStyle('druidic-warrior'),
  'sorcerer-metamagic': [
    {
      kind: 'options',
      id: 'metamagic',
      count: 2,
      countProgressionId: null,
      optionIds: [
        'quickened-spell',
        'seeking-spell',
        'careful-spell',
        'distant-spell',
        'extended-spell',
        'twinned-spell',
        'heightened-spell',
        'empowered-spell',
        'subtle-spell',
        'transmuted-spell',
      ],
    },
  ],
  'warlock-eldritch-invocations': [
    {
      kind: 'options',
      id: 'invocations',
      count: 1,
      countProgressionId: 'eldritch-invocations',
      optionIds: [
        'armor-of-shadows',
        'eldritch-smite',
        'agonizing-blast',
        'repelling-blast',
        'lifedrinker',
        'gift-of-the-depths',
        'gift-of-the-protectors',
        'thirsting-blade',
        'devouring-blade',
        'investment-of-the-chain-master',
        'eldritch-spear',
        'lessons-of-the-first-ones',
        'master-of-myriad-forms',
        'mask-of-many-faces',
        'eldritch-mind',
        'gaze-of-two-minds',
        'pact-of-the-chain',
        'pact-of-the-blade',
        'pact-of-the-tome',
        'ascendant-step',
        'otherworldly-leap',
        'whispers-of-the-grave',
        'one-with-shadows',
        'fiendish-vigor',
        'witch-sight',
        'misty-visions',
        'visions-of-distant-realms',
        'devils-sight',
      ],
    },
  ],
};

/** What the Spanish SRD says the two orders give besides their name. */
const OPTION_GRANTS: Readonly<Record<string, OptionGrants>> = {
  protector: { weaponCategories: ['martial'], armorCategories: ['heavy'] },
  warden: { weaponCategories: ['martial'], armorCategories: ['medium'] },
};

const warlock = (level: number, optionId?: string): OptionPrerequisite =>
  optionId === undefined ? { level } : { level, optionId };

/**
 * The "Requisitos" line of each invocation, as far as it is a level and another invocation.
 * "Un truco de brujo que cause daño" stays in the text, as the profile has no spell yet.
 */
const OPTION_PREREQUISITES: Readonly<Record<string, OptionPrerequisite>> = {
  'agonizing-blast': warlock(2),
  'ascendant-step': warlock(5),
  'devils-sight': warlock(2),
  'devouring-blade': warlock(12, 'thirsting-blade'),
  'eldritch-smite': warlock(5, 'pact-of-the-blade'),
  'eldritch-spear': warlock(2),
  'fiendish-vigor': warlock(2),
  'gaze-of-two-minds': warlock(5),
  'gift-of-the-depths': warlock(5),
  'gift-of-the-protectors': warlock(9, 'pact-of-the-tome'),
  'investment-of-the-chain-master': warlock(5, 'pact-of-the-chain'),
  'lessons-of-the-first-ones': warlock(2),
  lifedrinker: warlock(9, 'pact-of-the-blade'),
  'mask-of-many-faces': warlock(2),
  'master-of-myriad-forms': warlock(5),
  'misty-visions': warlock(2),
  'one-with-shadows': warlock(5),
  'otherworldly-leap': warlock(2),
  'repelling-blast': warlock(2),
  'thirsting-blade': warlock(5, 'pact-of-the-blade'),
  'visions-of-distant-realms': warlock(9),
  'whispers-of-the-grave': warlock(7),
  'witch-sight': warlock(15),
};

function traits(ids: readonly string[], glossary: Glossary): Trait[] {
  return ids.map((id) => ({ id, ...translate(glossary, 'featureOptions', id) }));
}

function options(ids: readonly string[], glossary: Glossary): FeatureOption[] {
  return traits(ids, glossary).map((trait) => {
    const grants = OPTION_GRANTS[trait.id];
    const prerequisite = OPTION_PREREQUISITES[trait.id];
    return {
      ...trait,
      ...(grants !== undefined && { grants }),
      ...(prerequisite !== undefined && { prerequisite }),
    };
  });
}

function resolveChoice(spec: ChoiceSpec, glossary: Glossary): FeatureChoice {
  if (spec.kind === 'feat') {
    const { alternativeIds, ...rest } = spec;
    return { ...rest, alternatives: traits(alternativeIds, glossary) };
  }
  if (spec.kind === 'options') {
    const { optionIds, ...rest } = spec;
    return { ...rest, options: options(optionIds, glossary) };
  }
  return spec;
}

/** The class level a feature is gained at: its level index ends with it, as in `barbarian-3`. */
export function featureLevel(raw: RawFeature): number {
  const level = Number(raw.level.index.split('-').at(-1));
  if (!Number.isInteger(level) || level < 1) {
    throw new Error(`Feature "${raw.index}" has no class level`);
  }
  return level;
}

export function mapFeature(
  raw: RawFeature,
  levelsOf: ReadonlyMap<string, readonly number[]>,
  glossary: Glossary,
): ClassFeature {
  const levels = levelsOf.get(raw.index);
  const [level] = levels ?? [];
  if (levels === undefined || level !== featureLevel(raw)) {
    throw new Error(`Feature "${raw.index}" is not in the level rows of its level`);
  }
  const { name, description } = translate(glossary, 'classFeatures', raw.index);
  if (level <= FULL_TEXT_MAX_LEVEL && description === '') {
    throw new Error(`Feature "${raw.index}" is of level ${level} and has no Spanish text`);
  }
  return {
    id: raw.index,
    name,
    level,
    levels,
    description,
    choices: (CHOICES[raw.index] ?? []).map((spec) => resolveChoice(spec, glossary)),
  };
}

/** The features of a class, or of one of its subclasses, from the lowest level up. */
export function mapFeatures(
  raw: readonly RawFeature[],
  classId: string,
  subclassId: string | undefined,
  levelsOf: ReadonlyMap<string, readonly number[]>,
  glossary: Glossary,
): ClassFeature[] {
  return raw
    .filter((feature) => feature.class.index === classId && feature.subclass?.index === subclassId)
    .map((feature) => mapFeature(feature, levelsOf, glossary))
    .sort((a, b) => a.level - b.level);
}

export function mapSubclasses(
  raw: RawClass,
  features: readonly RawFeature[],
  levelsOf: ReadonlyMap<string, readonly number[]>,
  glossary: Glossary,
): Subclass[] {
  return raw.subclasses.map(({ index }) => ({
    id: index,
    name: translate(glossary, 'subclasses', index).name,
    features: mapFeatures(features, raw.index, index, levelsOf, glossary),
    alwaysPreparedSpells: [],
  }));
}

interface Tables {
  readonly choices: Readonly<Record<string, readonly ChoiceSpec[]>>;
  readonly grants: Readonly<Record<string, unknown>>;
  readonly prerequisites: Readonly<Record<string, unknown>>;
}

const TABLES: Tables = {
  choices: CHOICES,
  grants: OPTION_GRANTS,
  prerequisites: OPTION_PREREQUISITES,
};

/** Picks, grants and prerequisites of features or options the data no longer has: the data changed. */
export function assertChoicesUsed(featureIds: ReadonlySet<string>, tables: Tables = TABLES): void {
  for (const id of Object.keys(tables.choices)) {
    if (!featureIds.has(id)) {
      throw new Error(`The choices of feature "${id}" match no feature`);
    }
  }
  const optionIds = new Set(
    Object.values(tables.choices).flatMap((specs) =>
      specs.flatMap((spec) => (spec.kind === 'options' ? spec.optionIds : [])),
    ),
  );
  for (const id of [...Object.keys(tables.grants), ...Object.keys(tables.prerequisites)]) {
    if (!optionIds.has(id)) {
      throw new Error(`The data of option "${id}" matches no option`);
    }
  }
}
