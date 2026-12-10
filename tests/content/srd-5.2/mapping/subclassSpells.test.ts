import { describe, expect, it } from 'vitest';
import {
  assertSubclassSpellsUsed,
  mapAlwaysPrepared,
} from '../../../../src/content/srd-5.2/mapping/subclassSpells';

const table = {
  life: [
    { level: 3, spellIds: ['aid', 'bless'] },
    { level: 5, spellIds: ['revivify'] },
    { level: 7, spellIds: ['death-ward'] },
  ],
  land: [
    { level: 3, optionId: 'arid', spellIds: ['blur'] },
    { level: 5, optionId: 'arid', spellIds: ['fireball'] },
    { level: 7, optionId: 'arid', spellIds: ['blight'] },
  ],
  mixed: [{ level: 7, spellIds: ['bless', 'death-ward'] }],
  ghost: [{ level: 3, spellIds: ['bless', 'nothing'] }],
};

const spells = new Set(['aid', 'bless', 'revivify', 'death-ward', 'blur', 'fireball', 'blight']);

describe('mapAlwaysPrepared', () => {
  it('gives every row of the subclass, whatever the level of its spells', () => {
    expect(mapAlwaysPrepared('life', spells, table)).toStrictEqual([
      { level: 3, spellIds: ['aid', 'bless'] },
      { level: 5, spellIds: ['revivify'] },
      { level: 7, spellIds: ['death-ward'] },
    ]);
    expect(mapAlwaysPrepared('mixed', spells, table)).toStrictEqual([
      { level: 7, spellIds: ['bless', 'death-ward'] },
    ]);
  });

  it('keeps the option each row belongs to', () => {
    expect(mapAlwaysPrepared('land', spells, table)).toStrictEqual([
      { level: 3, optionId: 'arid', spellIds: ['blur'] },
      { level: 5, optionId: 'arid', spellIds: ['fireball'] },
      { level: 7, optionId: 'arid', spellIds: ['blight'] },
    ]);
  });

  it('gives nothing to a subclass with no row', () => {
    expect(mapAlwaysPrepared('champion', spells, table)).toStrictEqual([]);
  });

  it('refuses a spell the data does not have', () => {
    expect(() => mapAlwaysPrepared('ghost', spells, table)).toThrow(
      'Subclass "ghost" has the unknown spell "nothing"',
    );
  });
});

describe('assertSubclassSpellsUsed', () => {
  it('accepts the subclasses of the data', () => {
    expect(() =>
      assertSubclassSpellsUsed(new Set(['life', 'land', 'mixed', 'ghost']), table),
    ).not.toThrow();
  });

  it('refuses the spells of a subclass the data lacks', () => {
    expect(() => assertSubclassSpellsUsed(new Set(['life', 'land', 'mixed']), table)).toThrow(
      'The spells of subclass "ghost" match no subclass',
    );
  });
});
