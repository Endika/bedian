import { describe, expect, it } from 'vitest';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import { srdSheetLayout } from '../../../../src/domain/mechanics/srd/srdSheetLayout';
import { classLevels, makeCharacter, srdProfile } from '../../character/characterFixtures';
import { clericCharacter, rogueCharacter } from '../../character/creationFixtures';
import { fighterAt, wizardAt } from '../../character/levelUpFixtures';
import { describeSheetLayout } from '../sheetLayoutContract';

const profile = await srdProfile();

const WITHOUT_SPELLS = [
  'abilities',
  'combat',
  'saves',
  'skills',
  'features',
  'proficiencies',
  'equipment',
  'personality',
];

describeSheetLayout('srdSheetLayout', srdSheetLayout, {
  profile,
  characters: [
    makeCharacter(),
    fighterAt(1, 0),
    wizardAt(1, 0),
    clericCharacter(),
    rogueCharacter(),
  ],
});

describe('srdSheetLayout facts', () => {
  const factsOf = (character: ReturnType<typeof makeCharacter>) =>
    srdSheetLayout.facts(character, profile, deriveStats(character, profile));

  it('counts a hit die for each class, with its levels', () => {
    expect(
      factsOf(makeCharacter({ classes: [classLevels('barbarian', 2), classLevels('wizard', 1)] }))
        .hitDice,
    ).toStrictEqual([
      { level: 2, die: 12 },
      { level: 1, die: 6 },
    ]);
  });

  it('keeps the training of the first class apart from what multiclassing adds', () => {
    const { training } = factsOf(
      makeCharacter({ classes: [classLevels('wizard', 1), classLevels('fighter', 1)] }),
    );
    expect(training.armorCategories).toStrictEqual(['light', 'medium', 'shield']);
    expect(training.weaponCategories).toStrictEqual(['simple', 'martial']);
    expect(training.languageIds).toStrictEqual(['common']);
  });

  it('names the tool of a background and leaves out the one that is yet to be picked', () => {
    const picked = factsOf(makeCharacter({ backgroundId: 'soldier' })).training.toolIds;
    const none = factsOf(
      makeCharacter({
        backgroundId: 'soldier',
        proficiencies: { ...makeCharacter().proficiencies, backgroundToolId: null },
      }),
    ).training.toolIds;
    expect(none).toStrictEqual(picked);
  });

  it('puts the species cantrips apart from the spells it always has ready', () => {
    const [source, ...rest] = factsOf(
      makeCharacter({
        speciesId: 'tiefling',
        speciesChoices: { 'fiendish-legacy': 'fiendish-legacy-abyssal' },
        speciesSpellcastingAbility: 'cha',
      }),
    ).spellSources;
    expect(rest).toStrictEqual([]);
    expect(source?.id).toBe('species');
    expect(source?.cantripIds).toContain('poison-spray');
    expect(source?.preparedIds).toStrictEqual([]);
    expect(source?.spellbookIds).toStrictEqual([]);
    expect(source?.casting?.abilityId).toBe('cha');
  });

  it('flags armor that is loud for the one who wears it', () => {
    const wearing = (itemId: string) =>
      factsOf(fighterAt(1, 0, { equipment: [{ itemId, quantity: 1, equipped: true }] }))
        .stealthDisadvantage;
    expect(wearing('plate-armor')).toBe(true);
    expect(wearing('leather-armor')).toBe(false);
    expect(factsOf(fighterAt(1, 0)).stealthDisadvantage).toBe(false);
  });
});

describe('srdSheetLayout', () => {
  it('leaves the spells out for a character that casts none', () => {
    expect(srdSheetLayout.blocks(deriveStats(fighterAt(1, 0), profile))).toEqual(WITHOUT_SPELLS);
  });

  it('puts the spells before the personality for a class that casts', () => {
    expect(srdSheetLayout.blocks(deriveStats(wizardAt(1, 0), profile))).toEqual([
      ...WITHOUT_SPELLS.slice(0, 7),
      'spells',
      'personality',
    ]);
  });

  it('shows the spells of a warlock, whose slots are Pact Magic', () => {
    const warlock = makeCharacter({ classes: [classLevels('warlock', 1)] });
    expect(srdSheetLayout.blocks(deriveStats(warlock, profile))).toContain('spells');
  });

  it('shows the spells that a species or a feat gives, even for a class that casts none', () => {
    const base = deriveStats(fighterAt(1, 0), profile);
    const innate = { abilityId: 'cha' as const, saveDc: 10, attackBonus: 2 };
    expect(srdSheetLayout.blocks({ ...base, innateSpellcasting: innate })).toContain('spells');
    expect(
      srdSheetLayout.blocks({
        ...base,
        featSpellcasting: [{ ...innate, featId: 'magic-initiate', listClassId: 'wizard' }],
      }),
    ).toContain('spells');
  });

  it('shows the spells for any one source of them alone', () => {
    const base = deriveStats(fighterAt(1, 0), profile);
    const casting = deriveStats(wizardAt(1, 0), profile).spellcasting;
    const pact = deriveStats(
      makeCharacter({ classes: [classLevels('warlock', 1)] }),
      profile,
    ).pactMagic;
    expect(srdSheetLayout.blocks(base)).not.toContain('spells');
    expect(srdSheetLayout.blocks({ ...base, spellcasting: casting })).toContain('spells');
    expect(srdSheetLayout.blocks({ ...base, pactMagic: pact })).toContain('spells');
  });
});
