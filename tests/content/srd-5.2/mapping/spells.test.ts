import { describe, expect, it } from 'vitest';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawSpell } from '../../../../src/content/srd-5.2/mapping/raw';
import {
  assertSpellTermsUsed,
  assertSpellTextsUsed,
  mapSpell,
  mapSpellSchools,
  mapSpells,
  SpellDataError,
} from '../../../../src/content/srd-5.2/mapping/spells';
import { makeGlossary, without } from './glossaryFixture';

const glossary = makeGlossary();

const raw = (overrides: Partial<RawSpell> = {}): RawSpell => ({
  index: 'magic-missile',
  level: 1,
  school: { index: 'evocation' },
  classes: [{ index: 'sorcerer' }, { index: 'wizard' }],
  casting_time: 'Action',
  ritual: false,
  range: '120 feet',
  components: ['V', 'S'],
  duration: 'Instantaneous',
  concentration: false,
  ...overrides,
});

const map = (overrides: Partial<RawSpell> = {}) => mapSpell(raw(overrides), glossary);

describe('mapSpellSchools', () => {
  it('names each school in Spanish', () => {
    expect(mapSpellSchools([{ index: 'evocation' }, { index: 'divination' }], glossary)).toEqual([
      { id: 'evocation', name: 'Evocación' },
      { id: 'divination', name: 'Adivinación' },
    ]);
  });

  it('knows the eight schools', () => {
    const ids = [
      'abjuration',
      'conjuration',
      'divination',
      'enchantment',
      'evocation',
      'illusion',
      'necromancy',
      'transmutation',
    ];
    const names = mapSpellSchools(
      ids.map((index) => ({ index })),
      glossary,
    ).map(({ id, name }) => [id, name]);
    expect(names).toEqual([
      ['abjuration', 'Abjuración'],
      ['conjuration', 'Conjuración'],
      ['divination', 'Adivinación'],
      ['enchantment', 'Encantamiento'],
      ['evocation', 'Evocación'],
      ['illusion', 'Ilusionismo'],
      ['necromancy', 'Nigromancia'],
      ['transmutation', 'Transmutación'],
    ]);
  });

  it('refuses a school it cannot represent and one with no translation', () => {
    expect(() => mapSpellSchools([{ index: 'chronomancy' }], glossary)).toThrow(
      'Unsupported spell school "chronomancy"',
    );
    expect(() =>
      mapSpellSchools([{ index: 'evocation' }], without(glossary, 'spellSchools', 'evocation')),
    ).toThrow(MissingTranslationError);
  });
});

describe('mapSpell', () => {
  it('maps a spell with its Spanish text and its data', () => {
    expect(map()).toEqual({
      id: 'magic-missile',
      name: 'Proyectil mágico',
      level: 1,
      school: 'evocation',
      classes: ['sorcerer', 'wizard'],
      castingTime: 'Acción',
      range: '36 m',
      components: { verbal: true, somatic: true, material: null },
      duration: 'Instantáneo',
      concentration: false,
      ritual: false,
      description: 'Tres dardos.',
      higherLevel: null,
    });
  });

  it('keeps the paragraphs of the description and the higher-level text', () => {
    const spell = map({ index: 'fire-bolt', level: 0 });
    expect(spell.description).toBe('Lanzas fuego.\nOtro párrafo.');
    expect(spell.higherLevel).toBe('Más daño.');
  });

  it('reads each component from the data', () => {
    expect(map({ components: ['V'] }).components).toEqual({
      verbal: true,
      somatic: false,
      material: null,
    });
    expect(map({ components: ['S'] }).components).toEqual({
      verbal: false,
      somatic: true,
      material: null,
    });
  });

  it('gives the material in Spanish when the spell needs one', () => {
    const spell = map({ index: 'fireball', level: 3, components: ['V', 'S', 'M'] });
    expect(spell.components).toEqual({
      verbal: true,
      somatic: true,
      material: 'una pelota de guano',
    });
  });

  it('refuses a material that the data and the text do not agree on', () => {
    expect(() => map({ index: 'fireball', components: ['V', 'S'] })).toThrow(
      'Spell "fireball" has a material in Spanish it does not need',
    );
    expect(() => map({ components: ['V', 'S', 'M'] })).toThrow(
      'Spell "magic-missile" has no material in Spanish',
    );
  });

  it('keeps the concentration and ritual flags', () => {
    const spell = map({
      concentration: true,
      ritual: true,
      duration: 'up to 1 minute',
    });
    expect(spell.concentration).toBe(true);
    expect(spell.ritual).toBe(true);
    expect(map().concentration).toBe(false);
    expect(map().ritual).toBe(false);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])('accepts level %i', (level) => {
    expect(map({ level }).level).toBe(level);
  });

  it.each([
    'abjuration',
    'conjuration',
    'divination',
    'enchantment',
    'evocation',
    'illusion',
    'necromancy',
    'transmutation',
  ])('accepts the %s school', (school) => {
    expect(map({ school: { index: school } }).school).toBe(school);
  });

  it.each([10, -1, 1.5])('refuses level %s', (level) => {
    expect(() => map({ level })).toThrow(SpellDataError);
    expect(() => map({ level })).toThrow('Spell "magic-missile" has an unsupported level');
  });

  it('refuses a school it cannot represent', () => {
    expect(() => map({ school: { index: 'chronomancy' } })).toThrow(
      'Spell "magic-missile" has an unsupported school "chronomancy"',
    );
  });

  it('fails when the spell has no Spanish text', () => {
    expect(() => mapSpell(raw(), without(glossary, 'spells', 'magic-missile'))).toThrow(
      MissingTranslationError,
    );
  });

  it('names its errors', () => {
    expect(new SpellDataError('x', 'is odd').name).toBe('SpellDataError');
    expect(new SpellDataError('x', 'is odd').message).toBe('Spell "x" is odd');
  });
});

describe('casting time', () => {
  it.each([
    ['Action', 'Acción'],
    ['Bonus Action', 'Acción adicional'],
    ['Reaction', 'Reacción'],
    ['1 minute', '1 minuto'],
    ['10 minutes', '10 minutos'],
    ['1 hour', '1 hora'],
    ['8 hours', '8 horas'],
  ])('translates %s', (text, expected) => {
    expect(map({ casting_time: text }).castingTime).toBe(expected);
  });

  it('takes the Spanish text of a casting time that is more than the plain one', () => {
    expect(
      mapSpell(
        raw({ index: 'shield', casting_time: 'Reaction, which you take when you are hit' }),
        glossary,
      ).castingTime,
    ).toBe('Reacción, que llevas a cabo cuando te aciertan');
  });

  it.each(['about 1 minute', '1 minute or so', 'Action or ritual'])(
    'treats %s as more than a plain casting time',
    (text) => {
      expect(() => map({ casting_time: text })).toThrow(
        `Spell "magic-missile" needs its casting time in Spanish for "${text}"`,
      );
    },
  );

  it('refuses a complex casting time with no Spanish text', () => {
    expect(() => map({ casting_time: 'Reaction, which you take when hit' })).toThrow(
      'Spell "magic-missile" needs its casting time in Spanish for "Reaction, which you take when hit"',
    );
  });

  it('refuses a Spanish casting time the plain one does not need', () => {
    expect(() => mapSpell(raw({ index: 'shield' }), glossary)).toThrow(
      'Spell "shield" has a casting time in Spanish that the data does not need',
    );
  });
});

describe('range', () => {
  it.each([
    ['Self', 'Lanzador'],
    ['Touch', 'Toque'],
    ['Unlimited', 'Ilimitado'],
    ['Sight', 'Vista'],
    ['Special', 'Especial'],
    ['10 feet', '3 m'],
    ['15 feet', '4,5 m'],
    ['30 feet', '9 m'],
    ['60 feet', '18 m'],
    ['120 feet', '36 m'],
    ['150 feet', '45 m'],
    ['500 feet', '150 m'],
    ['1 mile', '1,5 km'],
    ['2 miles', '3 km'],
  ])('translates %s', (text, expected) => {
    expect(map({ range: text }).range).toBe(expected);
  });

  it.each(['near', 'feet', '10 yards', '1 foot far', 'about 30 feet', '30 feet away'])(
    'refuses %s',
    (text) => {
      expect(() => map({ range: text })).toThrow(
        `Spell "magic-missile" has an unsupported range "${text}"`,
      );
    },
  );
});

describe('duration', () => {
  it.each([
    ['Instantaneous', 'Instantáneo'],
    ['Special', 'Especial'],
    ['Until dispelled', 'Hasta que sea disipado'],
    ['Until dispelled or triggered', 'Hasta que sea disipado o se active'],
    ['1 round', '1 asalto'],
    ['2 rounds', '2 asaltos'],
    ['1 minute', '1 minuto'],
    ['10 minutes', '10 minutos'],
    ['1 hour', '1 hora'],
    ['8 hours', '8 horas'],
    ['24 hours', '24 horas'],
    ['1 day', '1 día'],
    ['10 days', '10 días'],
    ['Up to 1 hour', 'Hasta 1 hora'],
    ['up to 8 hours', 'Hasta 8 horas'],
    ['up to 1 minute', 'Hasta 1 minuto'],
  ])('translates %s', (text, expected) => {
    expect(map({ duration: text }).duration).toBe(expected);
  });

  it.each([
    ['up to 1 minute', 'Concentración, hasta 1 minuto'],
    ['up to 10 minutes', 'Concentración, hasta 10 minutos'],
    ['Up to 1 hour', 'Concentración, hasta 1 hora'],
  ])('puts the concentration first in %s', (text, expected) => {
    expect(map({ duration: text, concentration: true }).duration).toBe(expected);
  });

  it('refuses a concentration with no limit', () => {
    expect(() => map({ duration: '1 minute', concentration: true })).toThrow(
      'Spell "magic-missile" needs concentration but its duration has no limit',
    );
  });

  it.each([
    'forever',
    'up to forever',
    'up to',
    '1 fortnight',
    'not up to 1 hour',
    'about 1 minute',
    '1 minute or more',
    'up to 1 minute or more',
  ])('refuses %s', (text) => {
    expect(() => map({ duration: text })).toThrow(
      `Spell "magic-missile" has an unsupported duration "${text}"`,
    );
  });
});

describe('mapSpells', () => {
  it('maps every spell, whatever its level, sorted by level then id', () => {
    const spells = mapSpells(
      [
        raw({
          index: 'shield',
          level: 1,
          casting_time: 'Reaction, which you take when you are hit',
        }),
        raw({ index: 'guidance', level: 0 }),
        raw({ index: 'fireball', level: 3, components: ['V', 'S', 'M'] }),
        raw({ index: 'magic-missile', level: 1 }),
        raw({ index: 'wish', level: 9 }),
        raw({ index: 'fire-bolt', level: 0 }),
      ],
      glossary,
    );
    expect(spells.map(({ id, level }) => [id, level])).toEqual([
      ['fire-bolt', 0],
      ['guidance', 0],
      ['magic-missile', 1],
      ['shield', 1],
      ['fireball', 3],
      ['wish', 9],
    ]);
  });
});

describe('assertSpellTextsUsed', () => {
  const data = [raw({ index: 'guidance', level: 0 }), raw({ index: 'wish', level: 9 })];
  const texts = (...ids: string[]) => ({
    ...glossary,
    spells: Object.fromEntries(ids.map((id) => [id, { name: id, description: id }])),
  });

  it('accepts the texts of spells of the data, of any level', () => {
    expect(() => assertSpellTextsUsed(data, texts('guidance', 'wish'))).not.toThrow();
    expect(() => assertSpellTextsUsed(data, texts())).not.toThrow();
  });

  it('refuses a text of a spell the data lacks', () => {
    expect(() => assertSpellTextsUsed(data, texts('guidance', 'ghost'))).toThrow(
      'The Spanish text of spell "ghost" matches no spell',
    );
  });
});

describe('assertSpellTermsUsed', () => {
  const data = [raw({ range: 'Self', duration: 'Special' })];
  const terms = (ranges: string[], durations: string[]) => ({
    ...glossary,
    spellRanges: Object.fromEntries(ranges.map((id) => [id, { name: id }])),
    spellDurations: Object.fromEntries(durations.map((id) => [id, { name: id }])),
  });

  it('accepts the terms of the data', () => {
    expect(() => assertSpellTermsUsed(data, terms(['Self'], ['Special']))).not.toThrow();
    expect(() => assertSpellTermsUsed(data, terms([], []))).not.toThrow();
  });

  it('refuses a range or a duration the data lacks', () => {
    expect(() => assertSpellTermsUsed(data, terms(['Touch'], ['Special']))).toThrow(
      'The Spanish text "Touch" of spellRanges matches no spell',
    );
    expect(() => assertSpellTermsUsed(data, terms(['Self'], ['Instantaneous']))).toThrow(
      'The Spanish text "Instantaneous" of spellDurations matches no spell',
    );
  });
});

describe('terms without a glossary entry', () => {
  it('are not special, so they are refused as unsupported', () => {
    const bare = { ...glossary, spellRanges: {}, spellDurations: {} };
    expect(() => mapSpell(raw({ range: 'Self' }), bare)).toThrow(
      'Spell "magic-missile" has an unsupported range "Self"',
    );
    expect(() => mapSpell(raw({ duration: 'Special' }), bare)).toThrow(
      'Spell "magic-missile" has an unsupported duration "Special"',
    );
  });
});
