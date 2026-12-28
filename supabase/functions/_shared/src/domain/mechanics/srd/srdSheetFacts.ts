// Generated from src/domain/mechanics/srd/srdSheetFacts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { DerivedStats, InnateSpellcastingStats } from '../../character/DerivedStats.ts';
import { backgroundToolIds, classToolIds, featureLanguageIds } from '../../rules/grants.ts';
import type { RuleProfile, Spell, Trait } from '../../rules/RuleProfile.ts';
import type { SheetFacts, SheetFeatureGroup, SheetSpellSource } from '../SheetLayout.ts';
import { alteredSpellIds } from './alteredSpells.ts';
import { trainedCategories } from './armorClass.ts';
import { freeSpells, magicRecoveries, sorceryOf } from './classMagic.ts';
import { featProficiencies, featSpells } from './featChoices.ts';
import { multiclassEntry } from './multiclass.ts';
import { featuresOf, type ResolvedCharacter, resolveCharacter } from './resolveCharacter.ts';
import { spellBoosts } from './spellBoosts.ts';
import { alwaysPreparedSpellIds } from './subclassSpells.ts';
import { weaponTraining } from './weaponAttacks.ts';

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

const asTrait = ({ id, name, description }: Trait): Trait => ({ id, name, description });

const pickedLineages = ({ species, speciesPicks }: ResolvedCharacter) =>
  species.choices.flatMap((choice) =>
    choice.kind === 'lineage'
      ? choice.options.filter(({ id }) => speciesPicks.lineageOptionIds.includes(id))
      : [],
  );

function featureGroups(resolved: ResolvedCharacter): SheetFeatureGroup[] {
  const { species, background, originFeats, featSelections } = resolved;
  const classGroups = resolved.classes.flatMap(({ levels, definition }) => [
    {
      id: `class-${definition.id}`,
      title: definition.name,
      features: [
        ...definition.features.filter(({ level }) => level <= levels.level).map(asTrait),
        ...resolved.featureOptions
          .filter(({ classId }) => classId === definition.id)
          .map(({ option }) => asTrait(option)),
      ],
    },
    ...definition.subclasses
      .filter(({ id }) => id === levels.subclassId)
      .map((subclass) => ({
        id: `subclass-${subclass.id}`,
        title: subclass.name,
        features: subclass.features.filter(({ level }) => level <= levels.level).map(asTrait),
      })),
  ]);
  const lineages = pickedLineages(resolved);
  const originOf = (source: 'background' | 'species'): Trait[] =>
    originFeats.filter((origin) => origin.source === source).map(({ feat }) => asTrait(feat));
  return [
    ...classGroups,
    {
      id: `species-${species.id}`,
      title: species.forms,
      features: [...species.traits.map(asTrait), ...lineages.map(asTrait), ...originOf('species')],
    },
    {
      id: `background-${background.id}`,
      title: background.forms,
      features: originOf('background'),
    },
    { id: 'feats', title: 'Dotes', features: featSelections.map(({ feat }) => asTrait(feat)) },
  ].filter(({ features }) => features.length > 0);
}

function training(resolved: ResolvedCharacter): SheetFacts['training'] {
  const { firstClass, classes, profile, character, background } = resolved;
  const others = classes.slice(1).map(({ levels }) => multiclassEntry(profile, levels.classId));
  const { categories, weaponIds } = weaponTraining(resolved);
  return {
    armorCategories: [...trainedCategories(resolved)],
    weaponCategories: categories,
    weaponIds,
    toolIds: unique([
      ...classToolIds(firstClass.definition),
      ...backgroundToolIds(background, character.proficiencies.backgroundToolId),
      ...others.flatMap(({ proficiencies }) => proficiencies.toolIds),
      ...character.proficiencies.toolIds,
      ...featProficiencies(resolved).toolIds,
    ]),
    languageIds: unique([
      profile.languageTables.standard.knownByAllId,
      ...character.proficiencies.languageIds,
      ...classes.flatMap((resolvedClass) =>
        featureLanguageIds(featuresOf(resolvedClass), resolvedClass.levels.level),
      ),
    ]),
  };
}

const idsOf = (spells: readonly Spell[]): string[] => spells.map(({ id }) => id);

const existing = (profile: RuleProfile, ids: readonly string[]): Spell[] =>
  ids.flatMap((id) => profile.spells.filter((spell) => spell.id === id));

const castingFrom = ({
  abilityId,
  saveDc,
  attackBonus,
}: InnateSpellcastingStats): NonNullable<SheetSpellSource['casting']> => ({
  abilityId,
  saveDc,
  attackBonus,
});

function classSources(resolved: ResolvedCharacter, stats: DerivedStats): SheetSpellSource[] {
  const { character } = resolved;
  const picked = Object.values(character.classFeatureChoices).flatMap((byChoice) =>
    Object.values(byChoice).flat(),
  );
  const free = freeSpells(resolved);
  return stats.spellcasting.flatMap((casting) =>
    resolved.classes
      .filter(({ definition }) => definition.id === casting.classId)
      .map(({ definition, levels }) => {
        const held = character.spells.byClass[casting.classId];
        const own =
          held === undefined ? { cantripIds: [], preparedIds: [], spellbookIds: [] } : held;
        return {
          id: `class-${casting.classId}`,
          title: definition.name,
          casting: castingFrom(casting),
          cantripIds: [
            ...own.cantripIds,
            ...Object.values(character.spells.bonusCantripIds).flat(),
          ],
          preparedIds: own.preparedIds,
          spellbookIds: own.spellbookIds,
          grantedIds: unique([
            ...alwaysPreparedSpellIds(definition, levels.subclassId, levels.level, picked),
            ...free
              .filter(({ classId }) => classId === definition.id)
              .map(({ spellId }) => spellId),
          ]),
        };
      }),
  );
}

function speciesSources(resolved: ResolvedCharacter, stats: DerivedStats): SheetSpellSource[] {
  const { species, profile, totalLevel } = resolved;
  const lineageSpells = pickedLineages(resolved).flatMap(({ spells }) => spells);
  const spells = existing(
    profile,
    [...species.spells, ...lineageSpells]
      .filter(({ level }) => level <= totalLevel)
      .map(({ spellId }) => spellId),
  );
  if (spells.length === 0) return [];
  const { innateSpellcasting } = stats;
  return [
    {
      id: 'species',
      title: species.forms,
      casting: innateSpellcasting === null ? null : castingFrom(innateSpellcasting),
      cantripIds: idsOf(spells.filter(({ level }) => level === 0)),
      preparedIds: [],
      spellbookIds: [],
      grantedIds: idsOf(spells.filter(({ level }) => level > 0)),
    },
  ];
}

function featSources(resolved: ResolvedCharacter, stats: DerivedStats): SheetSpellSource[] {
  const { profile } = resolved;
  return featSpells(resolved).flatMap(({ featId, choices }, index) =>
    profile.feats
      .filter(({ id }) => id === featId)
      .flatMap((feat) =>
        stats.featSpellcasting
          .filter((_, position) => position === index)
          .map((casting) => ({
            id: `feat-${featId}-${index}`,
            title: feat.name,
            casting: castingFrom(casting),
            cantripIds: choices.cantripIds,
            preparedIds: choices.spellIds,
            spellbookIds: [],
            grantedIds: [],
          })),
      ),
  );
}

export function srdSheetFacts(
  character: Character,
  profile: RuleProfile,
  stats: DerivedStats,
): SheetFacts {
  const resolved = resolveCharacter(character, profile);
  return {
    hitDice: resolved.classes.map(({ levels, definition }) => ({
      level: levels.level,
      die: definition.hitDie,
    })),
    featureGroups: featureGroups(resolved),
    training: training(resolved),
    spellSources: [
      ...classSources(resolved, stats),
      ...speciesSources(resolved, stats),
      ...featSources(resolved, stats),
    ],
    freeSpells: freeSpells(resolved),
    alteredSpellIds: alteredSpellIds(resolved),
    spellBoosts: spellBoosts(resolved, stats),
    recoveries: magicRecoveries(resolved),
    sorcery: sorceryOf(resolved),
    stealthDisadvantage: resolved.bodyArmor?.stealthDisadvantage === true,
  };
}
