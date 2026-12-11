import { describe, expect, test } from 'vitest';
import { nameOfSubject } from '../../../../src/application/character/wizard/names';
import { profile } from './wizardHarness';

describe('the name of a subject', () => {
  test('is the name of the option of a lineage, which no other table holds', () => {
    expect(nameOfSubject(profile, 'draconic-ancestor-black', null)).toBe('Negro');
  });

  test('is the name of the option of a class feature, which no other table holds', () => {
    expect(nameOfSubject(profile, 'protector', null)).toBe('Protector');
  });

  test('is the name of the feature for a feature and one of its choices', () => {
    expect(nameOfSubject(profile, 'fighter-fighting-style.style', null)).toBe('Estilo de combate');
  });

  test('is never the id when nothing has that id', () => {
    expect(nameOfSubject(profile, 'nothing-called-this.choice', null)).toBe('eso');
  });
});
