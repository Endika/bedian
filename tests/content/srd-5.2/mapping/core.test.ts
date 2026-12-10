import { describe, expect, it } from 'vitest';
import {
  BASE_CURRENCY_ID,
  MAX_LEVEL,
  mapAbilities,
  mapCurrencies,
  mapItemCategories,
  mapLanguages,
  mapProficiencyBonuses,
  mapSkills,
  mapWeaponMasteries,
  mapWeaponProperties,
  PROFILE_ID,
  PROFILE_NAME,
  XP_BY_LEVEL,
} from '../../../../src/content/srd-5.2/mapping/core';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import { makeGlossary, without } from './glossaryFixture';

const glossary = makeGlossary();

describe('profile constants', () => {
  it('names the profile and fixes its base currency and level cap', () => {
    expect(PROFILE_ID).toBe('srd-5.2');
    expect(PROFILE_NAME).toBe('D&D · SRD 5.2');
    expect(BASE_CURRENCY_ID).toBe('cp');
    expect(MAX_LEVEL).toBe(20);
  });

  it('has the experience table of the SRD', () => {
    expect(XP_BY_LEVEL).toEqual([
      0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000,
      165000, 195000, 225000, 265000, 305000, 355000,
    ]);
  });
});

describe('mapAbilities', () => {
  it('translates the name and abbreviation', () => {
    expect(mapAbilities([{ index: 'str' }, { index: 'dex' }], glossary)).toEqual([
      { id: 'str', name: 'Fuerza', abbreviation: 'Fue' },
      { id: 'dex', name: 'Destreza', abbreviation: 'Des' },
    ]);
  });

  it('fails when a translation is missing', () => {
    expect(() => mapAbilities([{ index: 'str' }], without(glossary, 'abilities', 'str'))).toThrow(
      MissingTranslationError,
    );
  });
});

describe('mapSkills', () => {
  it('translates the name and keeps the ability', () => {
    expect(
      mapSkills(
        [
          { index: 'acrobatics', ability_score: { index: 'dex' } },
          { index: 'athletics', ability_score: { index: 'str' } },
        ],
        glossary,
      ),
    ).toEqual([
      { id: 'acrobatics', name: 'Acrobacias', ability: 'dex' },
      { id: 'athletics', name: 'Atletismo', ability: 'str' },
    ]);
  });
});

describe('mapLanguages', () => {
  it('marks as rare every language outside the standard table', () => {
    const ids = [
      'common',
      'common-sign-language',
      'draconic',
      'dwarvish',
      'elvish',
      'giant',
      'gnomish',
      'goblin',
      'halfling',
      'orc',
      'abyssal',
      'druidic',
    ];
    const languages = mapLanguages(
      ids.map((index) => ({ index })),
      glossary,
    );
    expect(languages.map((language) => [language.id, language.rare])).toEqual([
      ['common', false],
      ['common-sign-language', false],
      ['draconic', false],
      ['dwarvish', false],
      ['elvish', false],
      ['giant', false],
      ['gnomish', false],
      ['goblin', false],
      ['halfling', false],
      ['orc', false],
      ['abyssal', true],
      ['druidic', true],
    ]);
    expect(languages[1]).toEqual({
      id: 'common-sign-language',
      name: 'Lengua de signos común',
      rare: false,
    });
  });
});

describe('mapCurrencies', () => {
  it('values every coin in copper pieces', () => {
    expect(mapCurrencies(glossary)).toEqual([
      { id: 'cp', name: 'Pieza de cobre', abbreviation: 'pc', valueInBase: 1 },
      { id: 'sp', name: 'Pieza de plata', abbreviation: 'pp', valueInBase: 10 },
      { id: 'ep', name: 'Pieza de electro', abbreviation: 'pe', valueInBase: 50 },
      { id: 'gp', name: 'Pieza de oro', abbreviation: 'po', valueInBase: 100 },
      { id: 'pp', name: 'Pieza de platino', abbreviation: 'ppt', valueInBase: 1000 },
    ]);
  });
});

describe('mapProficiencyBonuses', () => {
  const cls = { index: 'x' };
  const bonusOf = (level: number) => 2 + Math.floor((level - 1) / 4);
  const full = Array.from({ length: 20 }, (_, index) => ({
    level: index + 1,
    prof_bonus: bonusOf(index + 1),
    class: cls,
  }));

  it('reads one bonus per level', () => {
    expect(mapProficiencyBonuses(full)).toEqual([
      2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
    ]);
  });

  it('ignores levels without a bonus, such as those of subclasses', () => {
    expect(mapProficiencyBonuses([{ level: 3, class: cls }, ...full])).toEqual(
      mapProficiencyBonuses(full),
    );
    expect(mapProficiencyBonuses([...full, { level: 3, class: cls }])).toEqual(
      mapProficiencyBonuses(full),
    );
  });

  it('accepts the same bonus given twice', () => {
    expect(mapProficiencyBonuses([...full, ...full])).toHaveLength(20);
  });

  it('ignores levels above the cap', () => {
    expect(mapProficiencyBonuses([...full, { level: 21, prof_bonus: 7, class: cls }])).toHaveLength(
      20,
    );
  });

  it('fails when two classes disagree', () => {
    expect(() => mapProficiencyBonuses([...full, { level: 3, prof_bonus: 9, class: cls }])).toThrow(
      'The data gives two proficiency bonuses for level 3',
    );
  });

  it('fails when a level is missing', () => {
    expect(() => mapProficiencyBonuses(full.filter(({ level }) => level !== 7))).toThrow(
      'The data has no proficiency bonus for level 7',
    );
    expect(() => mapProficiencyBonuses(full.slice(0, 19))).toThrow(
      'The data has no proficiency bonus for level 20',
    );
  });
});

describe('weapon terms and item categories', () => {
  it('translates weapon properties', () => {
    expect(mapWeaponProperties([{ index: 'finesse' }, { index: 'light' }], glossary)).toEqual([
      { id: 'finesse', name: 'Sutil', description: 'Fuerza o Destreza.' },
      { id: 'light', name: 'Ligera', description: 'Ataque extra.' },
    ]);
  });

  it('translates weapon masteries', () => {
    expect(mapWeaponMasteries([{ index: 'sap' }], glossary)).toEqual([
      { id: 'sap', name: 'Debilitar', description: 'Desventaja.' },
    ]);
  });

  it('does not mix up the two groups', () => {
    expect(() => mapWeaponProperties([{ index: 'sap' }], glossary)).toThrow(
      MissingTranslationError,
    );
    expect(() => mapWeaponMasteries([{ index: 'finesse' }], glossary)).toThrow(
      MissingTranslationError,
    );
  });

  it('translates item categories', () => {
    expect(mapItemCategories(['weapons', 'gaming-sets'], glossary)).toEqual([
      { id: 'weapons', name: 'Armas' },
      { id: 'gaming-sets', name: 'Juegos' },
    ]);
  });
});
