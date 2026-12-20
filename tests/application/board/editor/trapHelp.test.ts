import { describe, expect, test } from 'vitest';
import {
  CUSTOM_TRAP_CHOICE,
  DEFAULT_TRAP,
  NO_TRAP_CHOICE,
  srdTrapById,
  TRAP_ABILITY_OPTIONS,
  trapChoice,
} from '../../../../src/application/board/editor/trapHelp';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import { SRD_TRAPS } from '../../../../src/domain/board/secrets/srdTraps';
import { simpleMap } from '../../../domain/board/mapFixtures';

describe('the trap picker', () => {
  test('knows a trap as none, one of the SRD or one made by hand', () => {
    expect(trapChoice(undefined)).toBe(NO_TRAP_CHOICE);
    for (const srd of SRD_TRAPS) expect(trapChoice(srd.trap)).toBe(srd.id);
    expect(trapChoice(DEFAULT_TRAP)).toBe(CUSTOM_TRAP_CHOICE);
  });

  test('finds a trap of the SRD by its id, and none for any other', () => {
    expect(srdTrapById('falling-net')?.name).toBe('Red que cae');
    expect(srdTrapById('custom')).toBeUndefined();
  });

  test('offers the six abilities by name', () => {
    expect(TRAP_ABILITY_OPTIONS.map(({ label }) => label)).toStrictEqual([
      'Fuerza',
      'Destreza',
      'Constitución',
      'Inteligencia',
      'Sabiduría',
      'Carisma',
    ]);
  });

  test('has a default that a map takes', () => {
    const map = simpleMap();
    expect(() =>
      assertGridMap({
        ...map,
        zones: [
          {
            id: 'z',
            kind: 'trap',
            name: 'T',
            dc: null,
            skillId: null,
            cells: [0],
            trap: DEFAULT_TRAP,
          },
        ],
      }),
    ).not.toThrow();
  });
});
