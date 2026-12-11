import { describe, expect, it } from 'vitest';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import { srdSheetFacts } from '../../../../src/domain/mechanics/srd/srdSheetFacts';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { sharedProfile } from '../../../fakes/fakeProfiles';
import { classLevels, makeCharacter } from '../../character/characterFixtures';
import { clericCharacter, clericInitiate } from '../../character/creationFixtures';
import { fighterAt } from '../../character/levelUpFixtures';
import { spellsOf } from '../../character/spells';

const profile = await sharedProfile();

const factsOf = (character: ReturnType<typeof makeCharacter>, using: RuleProfile = profile) =>
  srdSheetFacts(character, using, deriveStats(character, using));

const groupsOf = (character: ReturnType<typeof makeCharacter>) =>
  factsOf(character).featureGroups.map(({ id, features }) => [id, features.map(({ id: f }) => f)]);

const tiefling = (level: number) =>
  makeCharacter({
    speciesId: 'tiefling',
    classes: [classLevels('fighter', level)],
    speciesChoices: { 'fiendish-legacy': 'fiendish-legacy-abyssal' },
  });

describe('the feature groups', () => {
  it('lists the class features up to the level, the origin feats where they come from, and the feats', () => {
    expect(groupsOf(fighterAt(1, 0))).toStrictEqual([
      [
        'class-fighter',
        ['fighter-fighting-style', 'fighter-second-wind', 'fighter-weapon-mastery'],
      ],
      ['species-human', ['resourceful', 'skillful', 'versatile', 'alert']],
      ['background-soldier', ['savage-attacker']],
      ['feats', ['archery']],
    ]);
    expect(
      factsOf(fighterAt(1, 0))
        .featureGroups.map(({ title }) => title)
        .at(-1),
    ).toBe('Dotes');
  });

  it('adds the features of a level when the character reaches it', () => {
    expect(groupsOf(fighterAt(2, 0))[0]).toStrictEqual([
      'class-fighter',
      [
        'fighter-fighting-style',
        'fighter-second-wind',
        'fighter-weapon-mastery',
        'fighter-action-surge',
        'fighter-tactical-mind',
      ],
    ]);
  });

  it('gives the subclass a group of its own, with the features of its levels only', () => {
    const subclass = (level: number) =>
      groupsOf(
        makeCharacter({ classes: [classLevels('fighter', level, { subclassId: 'champion' })] }),
      );
    expect(subclass(3).map(([id]) => id)).toStrictEqual([
      'class-fighter',
      'subclass-champion',
      'species-human',
      'background-soldier',
    ]);
    expect(subclass(3)[1]).toStrictEqual([
      'subclass-champion',
      ['champion-improved-critical', 'champion-remarkable-athlete'],
    ]);
    expect(subclass(6)[1]?.[1]).toStrictEqual([
      'champion-improved-critical',
      'champion-remarkable-athlete',
    ]);
    expect(subclass(7)[1]?.[1]).toStrictEqual([
      'champion-improved-critical',
      'champion-remarkable-athlete',
      'champion-additional-fighting-style',
    ]);
  });

  it('gives no subclass group to a character that has not chosen one', () => {
    expect(
      groupsOf(makeCharacter({ classes: [classLevels('fighter', 3)] })).map(([id]) => id),
    ).toStrictEqual(['class-fighter', 'species-human', 'background-soldier']);
  });

  it('gives each class the options it chose and no others', () => {
    const groups = groupsOf(
      clericCharacter({ classes: [classLevels('cleric', 1), classLevels('wizard', 1)] }),
    );
    expect(groups.slice(0, 2)).toStrictEqual([
      ['class-cleric', ['cleric-spellcasting', 'cleric-divine-order', 'protector']],
      ['class-wizard', ['wizard-spellcasting', 'wizard-ritual-adept', 'wizard-arcane-recovery']],
    ]);
  });

  it('adds the lineage the species picked, and none of the others', () => {
    const elf = makeCharacter({
      speciesId: 'elf',
      speciesChoices: { 'elven-lineage': 'elven-lineage-high-elf', 'keen-senses': 'perception' },
    });
    expect(groupsOf(elf)[1]).toStrictEqual([
      'species-elf',
      [
        'darkvision-60',
        'elven-lineage',
        'fey-ancestry',
        'keen-senses',
        'trance',
        'elven-lineage-high-elf',
      ],
    ]);
  });
});

describe('the training', () => {
  const withMulticlass = (
    classId: string,
    proficiencies: Partial<RuleProfile['multiclassing']['classes'][number]['proficiencies']>,
  ): RuleProfile => ({
    ...profile,
    multiclassing: {
      ...profile.multiclassing,
      classes: profile.multiclassing.classes.map((entry) =>
        entry.classId === classId
          ? { ...entry, proficiencies: { ...entry.proficiencies, ...proficiencies } }
          : entry,
      ),
    },
  });

  it('takes what the first class gives in full, not what multiclassing into it would give', () => {
    const trained = withMulticlass('wizard', {
      weaponCategories: ['martial'],
      toolIds: ['thieves-tools'],
    });
    const { training } = factsOf(makeCharacter({ classes: [classLevels('wizard', 1)] }), trained);
    expect(training.weaponCategories).toStrictEqual(['simple']);
    expect(training.toolIds).toStrictEqual([]);
  });

  it('adds what multiclassing into another class gives', () => {
    const { training } = factsOf(
      makeCharacter({ classes: [classLevels('fighter', 1), classLevels('rogue', 1)] }),
    );
    expect(training.toolIds).toStrictEqual(['thieves-tools']);
  });

  it('lists the weapons of the class and then the ones the character picked', () => {
    const { training } = factsOf(
      makeCharacter({
        classes: [classLevels('monk', 1)],
        proficiencies: { ...makeCharacter().proficiencies, weaponIds: ['rapier'] },
      }),
    );
    expect(training.weaponIds).toStrictEqual(['scimitar', 'shortsword', 'hand-crossbow', 'rapier']);
  });
});

describe('the spell sources', () => {
  it('gives the species cantrips and the spells it has ready, by level of the character', () => {
    const species = (level: number) => factsOf(tiefling(level)).spellSources;
    expect(
      species(1).map(({ id, cantripIds, grantedIds }) => [id, cantripIds, grantedIds]),
    ).toStrictEqual([['species', ['thaumaturgy', 'poison-spray'], []]]);
    expect(species(2)[0]?.grantedIds).toStrictEqual([]);
    expect(species(3)[0]?.cantripIds).toStrictEqual(['thaumaturgy', 'poison-spray']);
    expect(species(3)[0]?.grantedIds).toStrictEqual(['ray-of-sickness']);
    expect(species(5)[0]?.grantedIds).toStrictEqual(['ray-of-sickness', 'hold-person']);
  });

  it('gives nothing for a species with no spells', () => {
    expect(factsOf(fighterAt(1, 0)).spellSources).toStrictEqual([]);
  });

  it('gives each casting class its own source, in the order of the classes', () => {
    const sources = factsOf(
      makeCharacter({ classes: [classLevels('wizard', 1), classLevels('cleric', 1)] }),
    ).spellSources;
    expect(sources.map(({ id }) => id)).toStrictEqual(['class-wizard', 'class-cleric']);
  });

  it('gives a class that has picked no spells yet empty lists', () => {
    const [source] = factsOf(
      makeCharacter({ classes: [classLevels('wizard', 1)], spells: spellsOf({}) }),
    ).spellSources;
    expect(source?.cantripIds).toStrictEqual([]);
    expect(source?.preparedIds).toStrictEqual([]);
    expect(source?.spellbookIds).toStrictEqual([]);
    expect(source?.grantedIds).toStrictEqual([]);
  });

  it('lists the spells a class picked and the cantrips that others give it', () => {
    const [source] = factsOf(
      makeCharacter({
        classes: [classLevels('wizard', 1)],
        spells: spellsOf(
          {
            wizard: { cantripIds: ['light'], preparedIds: ['shield'], spellbookIds: ['sleep'] },
          },
          { 'magic-initiate': ['mage-hand'] },
        ),
      }),
    ).spellSources;
    expect(source?.cantripIds).toStrictEqual(['light', 'mage-hand']);
    expect(source?.preparedIds).toStrictEqual(['shield']);
    expect(source?.spellbookIds).toStrictEqual(['sleep']);
  });

  it('gives a feat the spells it picked, and no spellbook and nothing always ready', () => {
    expect(
      factsOf(
        makeCharacter({
          backgroundId: 'acolyte',
          originFeats: { background: clericInitiate, species: null },
        }),
      ).spellSources,
    ).toStrictEqual([
      {
        id: 'feat-magic-initiate-0',
        title: 'Iniciado en la magia',
        casting: expect.objectContaining({ abilityId: 'wis' }),
        cantripIds: ['spare-the-dying', 'thaumaturgy'],
        preparedIds: ['cure-wounds'],
        spellbookIds: [],
        grantedIds: [],
      },
    ]);
  });
});
