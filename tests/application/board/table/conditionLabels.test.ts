import { describe, expect, test } from 'vitest';
import {
  badgesOf,
  CONDITION_IDS,
  conditionNamesOf,
} from '../../../../src/application/board/table/conditionLabels';

describe('the badges of a token', () => {
  test('are none for a token that carries nothing', () => {
    expect(badgesOf({ conditions: [], exhaustion: 0 })).toStrictEqual([]);
  });

  test('each condition has its name and a code of two letters that no other has', () => {
    const codes = CONDITION_IDS.map(({ code }) => code);
    expect(new Set(codes).size).toBe(14);
    expect(codes.every((code) => /^[A-Z][a-z]$/.test(code))).toBe(true);
    expect(badgesOf({ conditions: ['blinded'], exhaustion: 0 })).toStrictEqual([
      { id: 'blinded', name: 'Cegado', code: 'Ce' },
    ]);
  });

  test('the surrender and the rage come after them', () => {
    expect(
      badgesOf({
        conditions: ['concentrating', 'innate-sorcery', 'raging', 'surrendered'],
        exhaustion: 0,
      }),
    ).toStrictEqual([
      { id: 'surrendered', name: 'Rendido', code: 'Re' },
      { id: 'raging', name: 'En furia', code: 'Fu' },
      { id: 'innate-sorcery', name: 'Hechicería innata', code: 'Hi' },
      { id: 'concentrating', name: 'Concentración', code: 'Co' },
    ]);
  });

  test('come in the order of the rules, whatever the order they are carried in', () => {
    expect(
      conditionNamesOf({ conditions: ['prone', 'grappled', 'blinded'], exhaustion: 0 }),
    ).toStrictEqual(['Agarrado', 'Cegado', 'Derribado']);
  });

  test('end with the exhaustion, which says its level', () => {
    expect(badgesOf({ conditions: ['prone'], exhaustion: 2 })).toStrictEqual([
      { id: 'prone', name: 'Derribado', code: 'De' },
      { name: 'Cansancio 2', code: 'C2' },
    ]);
    expect(badgesOf({ conditions: [], exhaustion: 6 })).toStrictEqual([
      { name: 'Cansancio 6', code: 'C6' },
    ]);
  });

  test('show a condition that the table does not name as its id, after the ones it names', () => {
    expect(badgesOf({ conditions: ['dazed', 'prone'], exhaustion: 0 })).toStrictEqual([
      { id: 'prone', name: 'Derribado', code: 'De' },
      { name: 'dazed', code: 'da' },
    ]);
  });
});
