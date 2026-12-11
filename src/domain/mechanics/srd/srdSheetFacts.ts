import type { Character } from '../../character/Character';
import type { DerivedStats, InnateSpellcastingStats } from '../../character/DerivedStats';
import { backgroundToolIds, classToolIds, featureLanguageIds } from '../../rules/grants';
import type { OptionGrants, RuleProfile, Spell, Trait } from '../../rules/RuleProfile';
import type { SheetFacts, SheetFeatureGroup, SheetSpellSource } from '../SheetLayout';
import { trainedCategories } from './armorClass';
import { featProficiencies, featSpells } from './featChoices';
import { multiclassEntry } from './multiclass';
import { featuresOf, type ResolvedCharacter, resolveCharacter } from './resolveCharacter';
import { alwaysPreparedSpellIds } from './subclassSpells';

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

const asTrait = ({ id, name, description }: Trait): Trait => ({ id, name, description });

function featureGroups(resolved: ResolvedCharacter): SheetFeatureGroup[] {
  const { species, speciesPicks, background, originFeats, featSelections } = resolved;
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
  const lineages = species.choices.flatMap((choice) =>
    choice.kind === 'lineage'
      ? choice.options.filter(({ id }) => speciesPicks.lineageOptionIds.includes(id))
      : [],
  );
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
  const { firstClass, classes, profile, featureOptions, character, background } = resolved;
  const grants = featureOptions
    .map(({ option }) => option.grants)
    .filter((found): found is OptionGrants => found !== undefined);
  const others = classes.slice(1).map(({ levels }) => multiclassEntry(profile, levels.classId));
  const { categories, weaponIds } = firstClass.definition.weaponProficiencies;
  return {
    armorCategories: [...trainedCategories(resolved)],
    weaponCategories: unique([
      ...categories,
      ...others.flatMap(({ proficiencies }) => proficiencies.weaponCategories),
      ...grants.flatMap((granted) => granted.weaponCategories),
    ]),
    weaponIds: unique([...weaponIds, ...character.proficiencies.weaponIds]),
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
          grantedIds: alwaysPreparedSpellIds(definition, levels.subclassId, levels.level, picked),
        };
      }),
  );
}

function speciesSources(resolved: ResolvedCharacter, stats: DerivedStats): SheetSpellSource[] {
  const { species, speciesPicks, profile, totalLevel } = resolved;
  const lineageSpells = species.choices.flatMap((choice) =>
    choice.kind === 'lineage'
      ? choice.options
          .filter(({ id }) => speciesPicks.lineageOptionIds.includes(id))
          .flatMap(({ spells }) => spells)
      : [],
  );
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

/** What the lists of the sheet of the SRD 5.2 hold, worked out from the character as the rules resolve it. */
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
    stealthDisadvantage: resolved.bodyArmor?.stealthDisadvantage === true,
  };
}
