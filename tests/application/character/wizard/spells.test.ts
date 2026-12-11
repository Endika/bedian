import { describe, expect, test } from 'vitest';
import { originFeats } from '../../../../src/application/character/wizard/origin';
import {
  cantripsFromOthers,
  classSpellOptions,
  featSpellOptions,
  resolveDraft,
  speciesCantripIds,
} from '../../../../src/application/character/wizard/spells';
import type { ResolvedCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import { play, profile, wizardActions } from './wizardHarness';

const wizardStart = wizardActions.slice(0, 3);

describe('the spells of the class', () => {
  test('are the cantrips and the spells of level 1 on the list of the class', () => {
    const resolved = resolveDraft(play(wizardStart).draft, profile) as ResolvedCharacter;
    const options = classSpellOptions(resolved, profile);
    const list = profile.spells.filter(({ classes }) => classes.includes('wizard'));
    expect(options?.cantrips).toEqual(list.filter(({ level }) => level === 0));
    expect(options?.spells).toEqual(list.filter(({ level }) => level === 1));
    expect(options?.cantrips.length).toBeGreaterThan(0);
    expect(options?.spells.length).toBeGreaterThan(0);
    expect(options?.cantrips.map(({ id }) => id)).toContain('fire-bolt');
    expect(options?.cantrips.map(({ id }) => id)).not.toContain('sacred-flame');
    expect(options?.spells.map(({ id }) => id)).not.toContain('bless');
  });

  test('are none for a class that does not cast', () => {
    const fighter = resolveDraft(
      play([
        { type: 'select-class', classId: 'fighter' },
        { type: 'select-species', speciesId: 'human' },
        { type: 'select-background', backgroundId: 'soldier' },
      ]).draft,
      profile,
    ) as ResolvedCharacter;
    expect(classSpellOptions(fighter, profile)).toBeNull();
  });

  test('cannot be told while class, species and background are not picked', () => {
    expect(resolveDraft(play([]).draft, profile)).toBeNull();
  });
});

describe('the spells of a feat', () => {
  const sage = play([
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId: 'sage' },
  ]).draft;
  const featOf = (draft: typeof sage, source: 'background' | 'species') =>
    originFeats(draft, profile).find((candidate) => candidate.source === source) as ReturnType<
      typeof originFeats
    >[number];

  test('wait for the list to be picked', () => {
    const unpicked = { ...sage, backgroundFeat: { ...sage.backgroundFeat, listClassId: null } };
    expect(featSpellOptions(featOf(unpicked, 'background'), profile)).toBeNull();
  });

  test('are the cantrips and the spells of level 1 of the list picked', () => {
    const picked = { ...sage, backgroundFeat: { ...sage.backgroundFeat, listClassId: 'wizard' } };
    const options = featSpellOptions(featOf(picked, 'background'), profile);
    const list = profile.spells.filter(({ classes }) => classes.includes('wizard'));
    expect(options?.cantrips).toEqual(list.filter(({ level }) => level === 0));
    expect(options?.spells).toEqual(list.filter(({ level }) => level === 1));
    expect(options?.spec.kind).toBe('spells');
    expect(options?.cantrips.map(({ id }) => id)).not.toContain('sacred-flame');
  });

  test('are none for a feat that picks other things', () => {
    const skilled = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'soldier' },
      { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
    ]).draft;
    const withList = {
      ...skilled,
      speciesFeat: { ...skilled.speciesFeat, listClassId: 'wizard' },
    };
    expect(featSpellOptions(featOf(withList, 'species'), profile)).toBeNull();
  });

  test('are none for a feat without choices', () => {
    const alert = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'criminal' },
    ]).draft;
    const withList = {
      ...alert,
      backgroundFeat: { ...alert.backgroundFeat, listClassId: 'wizard' },
    };
    expect(featSpellOptions(featOf(withList, 'background'), profile)).toBeNull();
  });
});

describe('the cantrips of a species', () => {
  const species = (speciesId: string, choices: Record<string, string> = {}) => {
    const { draft } = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId },
    ]);
    return { ...draft, speciesChoices: choices };
  };

  test('are those of the species and of the lineage picked, and only the cantrips', () => {
    expect(
      speciesCantripIds(
        species('tiefling', { 'fiendish-legacy': 'fiendish-legacy-infernal' }),
        profile,
      ),
    ).toEqual(['thaumaturgy', 'fire-bolt']);
    expect(
      speciesCantripIds(species('elf', { 'elven-lineage': 'elven-lineage-high-elf' }), profile),
    ).toEqual(['prestidigitation']);
  });

  test('are none for a species that gives no spells, or before the lineage is picked', () => {
    expect(speciesCantripIds(species('human'), profile)).toEqual([]);
    expect(speciesCantripIds(species('elf'), profile)).toEqual([]);
    expect(speciesCantripIds(species('tiefling'), profile)).toEqual(['thaumaturgy']);
  });

  test('a lineage picked that gives no spell adds nothing', () => {
    expect(
      speciesCantripIds(
        species('dragonborn', { 'draconic-ancestry': 'draconic-ancestor-red' }),
        profile,
      ),
    ).toEqual([]);
  });
});

describe('the cantrips from the other sources', () => {
  const draft = {
    ...play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'tiefling' },
    ]).draft,
    spells: { cantripIds: ['class-one'], preparedIds: [], spellbookIds: [] },
    backgroundFeat: { ...play([]).draft.backgroundFeat, cantripIds: ['background-one'] },
    speciesFeat: { ...play([]).draft.speciesFeat, cantripIds: ['species-one'] },
  };

  test.each([
    ['class', ['thaumaturgy', 'background-one', 'species-one']],
    ['background', ['thaumaturgy', 'class-one', 'species-one']],
    ['species', ['thaumaturgy', 'class-one', 'background-one']],
  ] as const)('asking for %s leaves its own out', (asking, expected) => {
    expect(cantripsFromOthers(draft, profile, asking)).toEqual(expected);
  });
});
