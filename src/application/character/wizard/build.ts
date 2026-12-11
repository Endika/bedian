import {
  type AbilityIncreases,
  type AbilityScoreMethod,
  CHARACTER_SCHEMA_VERSION,
  type Character,
  type FeatChoices,
  type FeatSelection,
} from '../../../domain/character/Character';
import { deriveStats } from '../../../domain/character/deriveStats';
import { attempt } from '../../../domain/mechanics/srd/attempt';
import { picksFor } from '../../../domain/mechanics/srd/featureRequests';
import type { AbilityId, Background, RuleProfile } from '../../../domain/rules/RuleProfile';
import { baseScores, rolledOf } from './abilities';
import { classOf } from './catalogue';
import { levelOneRequests } from './classChoices';
import { ABILITY_IDS, type ByAbility, LOWEST_POINT_BUY_SCORE, type WizardDraft } from './draft';
import { budgetOf, chosenPackages, coinsOf, costOf, equipmentOf, packagesOf } from './equipment';
import {
  backgroundOf,
  listClassesOf,
  type OriginFeat,
  originFeats,
  speciesGivesSpells,
  speciesOf,
} from './origin';

const methodOf = (draft: WizardDraft, profile: RuleProfile): AbilityScoreMethod =>
  draft.method === 'rolled'
    ? { kind: 'rolled', dice: rolledOf(draft, profile).dice }
    : { kind: draft.method };

export function increasesOf(draft: WizardDraft, background: Background): AbilityIncreases {
  if (draft.increaseMode === 'one-one-one') {
    return Object.fromEntries(background.abilityOptions.map((id) => [id, 1]));
  }
  const given: [AbilityId | null, number][] = [
    [draft.increasePlusTwo, 2],
    [draft.increasePlusOne, 1],
  ];
  return Object.fromEntries(given.filter(([id]) => id !== null));
}

/**
 * What the person picked for an origin feat as the character stores it. A list or an ability
 * not picked yet takes the first the feat allows, so the draft can be worked out; the draft
 * reports it as missing.
 */
function featChoicesOf(feat: OriginFeat, background: Background | null): FeatChoices | null {
  const { spec, draft } = feat;
  if (spec === null) return null;
  if (spec.kind === 'proficiencies') {
    return { kind: 'proficiencies', skillIds: draft.skillIds, toolIds: draft.toolIds };
  }
  const lists = listClassesOf(feat.source, spec, background);
  return {
    kind: 'spells',
    listClassId: draft.listClassId ?? (lists[0] as string),
    abilityId: draft.abilityId ?? (spec.abilityIds[0] as AbilityId),
    cantripIds: draft.cantripIds,
    spellIds: draft.spellIds,
  };
}

function personalityOf({ personality }: WizardDraft): Character['personality'] {
  const trimmed = {
    traits: personality.traits.trim(),
    ideals: personality.ideals.trim(),
    bonds: personality.bonds.trim(),
    flaws: personality.flaws.trim(),
    relationships: personality.relationships.trim(),
  };
  return Object.values(trimmed).every((text) => text === '') ? null : trimmed;
}

/** The character the draft would make, however much of it is still missing; null until class, species and background are picked. */
export function buildCharacter(draft: WizardDraft, profile: RuleProfile): Character | null {
  const klass = classOf(profile, draft.classId);
  const species = speciesOf(profile, draft.speciesId);
  const background = backgroundOf(profile, draft.backgroundId);
  if (klass === null || species === null || background === null) return null;

  const picked = levelOneRequests(klass)
    .flatMap((request) =>
      request.choice.kind === 'options' || request.choice.kind === 'feat'
        ? [{ request, choiceId: request.choice.id, ids: picksFor(draft.featureChoices, request) }]
        : [],
    )
    .filter(({ ids }) => ids.length > 0);
  const isAlternative = ({ request, ids }: (typeof picked)[number]): boolean =>
    request.choice.kind === 'feat' &&
    request.choice.alternatives.some(({ id }) => ids.includes(id));
  const featPicks = picked.filter(
    (entry) => entry.request.choice.kind === 'feat' && !isAlternative(entry),
  );
  const feats: FeatSelection[] = featPicks.flatMap(({ ids }) =>
    ids.map((featId) => ({
      featId,
      source: { kind: 'class' as const, classId: klass.id, level: 1 },
      choices: null,
      abilityIncreases: {},
    })),
  );
  const optionPicks = picked.filter((entry) => !featPicks.includes(entry));
  const classFeatureChoices = Object.fromEntries(
    [...new Set(optionPicks.map(({ request }) => request.featureId))].map((featureId) => [
      featureId,
      Object.fromEntries(
        optionPicks
          .filter(({ request }) => request.featureId === featureId)
          .map(({ choiceId, ids }) => [choiceId, ids]),
      ),
    ]),
  );

  const scores = baseScores(draft, profile);
  const feat = (source: OriginFeat['source']) =>
    originFeats(draft, profile).find((candidate) => candidate.source === source);
  const packages = packagesOf(chosenPackages(draft, klass, background));
  const remaining = Math.max(0, budgetOf(packages, profile) - costOf(draft, profile));
  const backgroundFeat = feat('background') as OriginFeat;
  const speciesFeat = feat('species');
  const withoutHitPoints: Character = {
    schemaVersion: CHARACTER_SCHEMA_VERSION,
    id: draft.characterId,
    name: draft.name.trim(),
    grammaticalGender: draft.gender ?? 'neutral',
    speciesId: species.id,
    speciesChoices: draft.speciesChoices,
    speciesSpellcastingAbility: speciesGivesSpells(species, draft.speciesChoices)
      ? draft.speciesAbility
      : null,
    backgroundId: background.id,
    alignmentId: draft.alignmentId,
    classes: [{ classId: klass.id, subclassId: null, level: 1, hitPointRolls: [] }],
    baseAbilityScores: Object.fromEntries(
      ABILITY_IDS.map((id) => [id, scores[id] ?? LOWEST_POINT_BUY_SCORE]),
    ) as ByAbility<number>,
    backgroundAbilityIncreases: increasesOf(draft, background),
    classFeatureChoices,
    weaponMasteryIds: { [klass.id]: draft.masteryIds },
    feats,
    originFeats: {
      background: featChoicesOf(backgroundFeat, background),
      species: speciesFeat === undefined ? null : featChoicesOf(speciesFeat, background),
    },
    proficiencies: {
      skillIds: draft.skillIds,
      expertiseSkillIds: draft.expertiseSkillIds,
      toolIds: draft.toolIds,
      backgroundToolId: draft.backgroundToolId,
      languageIds: draft.languageIds,
      weaponIds: [],
    },
    equipment: equipmentOf(draft, packages, profile),
    coins: coinsOf(remaining, packages, profile),
    spells: {
      byClass: klass.spellcasting === null ? {} : { [klass.id]: draft.spells },
      bonusCantripIds: {},
    },
    hitPoints: { current: 1, temporary: 0 },
    xp: profile.xpByLevel[0] as number,
    personality: personalityOf(draft),
    creation: {
      abilityScoreMethod: methodOf(draft, profile),
      startingEquipment: {
        classPackageId: draft.classPackageId ?? '',
        backgroundPackageId: draft.backgroundPackageId ?? '',
      },
      purchases: draft.purchases,
    },
  };
  const stats = attempt(() => deriveStats(withoutHitPoints, profile)).value;
  return stats === null
    ? withoutHitPoints
    : { ...withoutHitPoints, hitPoints: { current: stats.maxHitPoints, temporary: 0 } };
}
