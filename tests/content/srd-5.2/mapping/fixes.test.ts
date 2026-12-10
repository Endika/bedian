import { describe, expect, it } from 'vitest';
import { parseClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';
import { realFixes } from './realFixes';

const valid = {
  packages: { 'bard:a': [{ itemId: 'dagger', quantity: 2, note: 'x' }] },
  choices: {
    f: [
      { kind: 'skill', id: 's', count: 1, pool: { source: 'any', skillIds: null } },
      { kind: 'language', id: 'l', count: 1 },
      { kind: 'feat', id: 'f', category: 'fighting-style', alternativeIds: [] },
      { kind: 'options', id: 'o', count: 1, countProgressionId: null, optionIds: ['a'] },
    ],
  },
  optionGrants: { a: { weaponCategories: ['martial'], armorCategories: [] } },
  optionPrerequisites: { a: { level: 5, optionId: 'b' }, b: {}, c: { level: 2 } },
  unarmoredDefense: { monk: ['wis'] },
  weaponMastery: { rogue: 2 },
  toolCategories: { bard: ['musical-instruments'] },
};

describe('parseClassFixes', () => {
  it('gives the tables back as they are', () => {
    expect(parseClassFixes(valid)).toStrictEqual(valid);
  });

  it('accepts the fix files of the repository', () => {
    expect(Object.keys(realFixes)).toEqual(Object.keys(valid));
    expect(Object.values(realFixes).every((entries) => Object.keys(entries).length > 0)).toBe(true);
  });

  it('accepts a stack of a category and a stack of the chosen tool', () => {
    const packages = {
      a: [
        { categoryId: 'x', quantity: 1 },
        { chosenTool: true, quantity: 1 },
      ],
    };
    expect(parseClassFixes({ ...valid, packages }).packages).toStrictEqual(packages);
  });

  it.each([
    'packages',
    'choices',
    'optionGrants',
    'optionPrerequisites',
    'unarmoredDefense',
    'weaponMastery',
    'toolCategories',
  ])('refuses %s that is not an object', (name) => {
    for (const bad of [[], null, 'x', 3]) {
      expect(() => parseClassFixes({ ...valid, [name]: bad })).toThrow(
        `Fix table "${name}" must be an object`,
      );
    }
  });

  it.each<[string, string, unknown]>([
    ['packages', 'a stack that is not an object', { 'bard:a': [3] }],
    ['packages', 'a list that is not a list', { 'bard:a': {} }],
    ['packages', 'a stack without quantity', { 'bard:a': [{ itemId: 'x' }] }],
    ['packages', 'a stack with a text quantity', { 'bard:a': [{ itemId: 'x', quantity: '1' }] }],
    ['packages', 'a stack that names nothing', { 'bard:a': [{ quantity: 1 }] }],
    [
      'packages',
      'a stack with a false chosen tool',
      { 'bard:a': [{ chosenTool: false, quantity: 1 }] },
    ],
    ['choices', 'a choice that is not an object', { f: [3] }],
    ['choices', 'a choice without id', { f: [{ kind: 'language', count: 1 }] }],
    ['choices', 'a choice of an unknown kind', { f: [{ kind: 'toString', id: 'x', count: 1 }] }],
    ['choices', 'a choice without kind', { f: [{ id: 'x' }] }],
    ['choices', 'a skill choice without pool', { f: [{ kind: 'skill', id: 'x', count: 1 }] }],
    ['choices', 'a language choice without count', { f: [{ kind: 'language', id: 'x' }] }],
    [
      'choices',
      'a feat choice without alternatives',
      { f: [{ kind: 'feat', id: 'x', category: 'c' }] },
    ],
    [
      'choices',
      'an options choice without options',
      { f: [{ kind: 'options', id: 'x', count: 1, countProgressionId: null }] },
    ],
    ['optionGrants', 'grants that are not an object', { a: [] }],
    ['optionGrants', 'grants without armor', { a: { weaponCategories: [] } }],
    ['optionGrants', 'grants without weapons', { a: { armorCategories: [] } }],
    ['optionGrants', 'grants of numbers', { a: { weaponCategories: [1], armorCategories: [] } }],
    ['optionPrerequisites', 'a prerequisite that is not an object', { a: 3 }],
    ['optionPrerequisites', 'a text level', { a: { level: '5' } }],
    ['optionPrerequisites', 'a numeric option', { a: { optionId: 5 } }],
    ['optionPrerequisites', 'an unknown key', { a: { levels: 5 } }],
    [
      'packages',
      'one bad stack among good ones',
      { a: [{ itemId: 'x', quantity: 1 }, { quantity: 1 }] },
    ],
    ['unarmoredDefense', 'abilities that are not a list', { monk: 'wis' }],
    ['unarmoredDefense', 'abilities of numbers', { monk: [1] }],
    ['weaponMastery', 'a text number', { rogue: '2' }],
    ['toolCategories', 'categories of numbers', { bard: [1] }],
  ])('refuses %s with %s', (name, _what, table) => {
    expect(() => parseClassFixes({ ...valid, [name]: table })).toThrow(
      `Fix table "${name}" has a malformed entry`,
    );
  });

  it('names the entry that is malformed', () => {
    expect(() => parseClassFixes({ ...valid, weaponMastery: { rogue: 2, paladin: 'x' } })).toThrow(
      'Fix table "weaponMastery" has a malformed entry "paladin"',
    );
  });
});
