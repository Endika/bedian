import { describe, expect, it } from 'vitest';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawSpell } from '../../../../src/content/srd-5.2/mapping/raw';
import {
  assertSpellEffectsUsed,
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

  it('gives a spell its effect', () => {
    const effect = {
      kind: 'sure',
      rangeFeet: 120,
      dice: { count: 1, die: 4 },
      damageTypeId: 'force',
    } as const;
    expect(mapSpell(raw(), glossary, effect).effect).toBe(effect);
    const [first] = mapSpells([raw()], glossary, { 'magic-missile': effect });
    expect(first?.effect).toBe(effect);
  });

  it('refuses a material that the data and the text do not agree on', () => {
    expect(() => map({ index: 'fireball', components: ['V', 'S'] })).toThrow(
      'Spell "fireball" has a material in Spanish it does not need',
    );
    expect(() => map({ components: ['V', 'S', 'M'] })).toThrow(
      'Spell "magic-missile" has no material in Spanish',
    );
  });

  it.each([-1])('refuses level %s', (level) => {
    expect(() => map({ level })).toThrow(SpellDataError);
    expect(() => map({ level })).toThrow('Spell "magic-missile" has an unsupported level');
  });

  it('refuses a school it cannot represent', () => {
    expect(() => map({ school: { index: 'chronomancy' } })).toThrow(
      'Spell "magic-missile" has an unsupported school "chronomancy"',
    );
  });

  it('names its errors', () => {
    expect(new SpellDataError('x', 'is odd').name).toBe('SpellDataError');
    expect(new SpellDataError('x', 'is odd').message).toBe('Spell "x" is odd');
  });
});

describe('casting time', () => {
  it.each([['Action', 'Acción']])('translates %s', (text, expected) => {
    expect(map({ casting_time: text }).castingTime).toBe(expected);
  });

  it.each(['1 minute or so'])('treats %s as more than a plain casting time', (text) => {
    expect(() => map({ casting_time: text })).toThrow(
      `Spell "magic-missile" needs its casting time in Spanish for "${text}"`,
    );
  });

  it('refuses a Spanish casting time the plain one does not need', () => {
    expect(() => mapSpell(raw({ index: 'shield' }), glossary)).toThrow(
      'Spell "shield" has a casting time in Spanish that the data does not need',
    );
  });
});

describe('range', () => {
  it.each([['1 mile', '1,5 km']])('translates %s', (text, expected) => {
    expect(map({ range: text }).range).toBe(expected);
  });

  it.each(['about 30 feet', '30 feet away'])('refuses %s', (text) => {
    expect(() => map({ range: text })).toThrow(
      `Spell "magic-missile" has an unsupported range "${text}"`,
    );
  });
});

describe('duration', () => {
  it.each([
    ['10 days', '10 días'],
    ['Up to 1 hour', 'Hasta 1 hora'],
  ])('translates %s', (text, expected) => {
    expect(map({ duration: text }).duration).toBe(expected);
  });

  it('refuses a concentration with no limit', () => {
    expect(() => map({ duration: '1 minute', concentration: true })).toThrow(
      'Spell "magic-missile" needs concentration but its duration has no limit',
    );
  });

  it.each(['not up to 1 hour'])('refuses %s', (text) => {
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
      {},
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

describe('assertSpellEffectsUsed', () => {
  const effect = { kind: 'heal', rangeFeet: 5, dice: { count: 1, die: 8 } } as const;

  it('refuses the effect of a spell the data lacks', () => {
    expect(() => assertSpellEffectsUsed([raw()], { 'magic-missile': effect })).not.toThrow();
    expect(() => assertSpellEffectsUsed([raw()], { ghost: effect })).toThrow(
      'The effect of spell "ghost" matches no spell',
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
