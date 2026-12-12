import { describe, expect, test } from 'vitest';
import { CREATURE_ICON_IDS, creatureIconId } from '../../../src/application/assets/creatureIcon';

describe('creatureIconId', () => {
  test.each([
    'aberration',
    'beast',
    'celestial',
    'construct',
    'dragon',
    'elemental',
    'fey',
    'fiend',
    'giant',
    'humanoid',
    'monstrosity',
    'ooze',
    'plant',
    'undead',
  ])('gives %s its own icon', (type) => {
    expect(creatureIconId(type)).toBe(type);
  });

  test('ignores case and surrounding spaces', () => {
    expect(creatureIconId('Dragon')).toBe('dragon');
    expect(creatureIconId('UNDEAD')).toBe('undead');
    expect(creatureIconId('  ooze\n')).toBe('ooze');
  });

  test('falls back to the generic icon', () => {
    expect(creatureIconId('swarm')).toBe('generic');
    expect(creatureIconId('')).toBe('generic');
    expect(creatureIconId('   ')).toBe('generic');
    expect(creatureIconId('generic')).toBe('generic');
    expect(creatureIconId('dragon turtle')).toBe('generic');
    expect(creatureIconId('toString')).toBe('generic');
    expect(creatureIconId(null)).toBe('generic');
    expect(creatureIconId(undefined)).toBe('generic');
  });

  test('knows the fourteen types of the SRD and the generic one, once each', () => {
    expect([...CREATURE_ICON_IDS]).toStrictEqual([
      'aberration',
      'beast',
      'celestial',
      'construct',
      'dragon',
      'elemental',
      'fey',
      'fiend',
      'giant',
      'humanoid',
      'monstrosity',
      'ooze',
      'plant',
      'undead',
      'generic',
    ]);
  });
});
