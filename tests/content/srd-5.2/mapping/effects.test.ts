import { describe, expect, it } from 'vitest';
import { mapEffects } from '../../../../src/content/srd-5.2/mapping/effects';

describe('mapEffects', () => {
  it('keeps the effects of every source, in the order of the fix file', () => {
    const table = {
      alert: [{ kind: 'initiative', add: 'proficiency' }],
      'barbarian-rage': [{ kind: 'max-hp', perLevel: 1, scope: 'class' }],
      trance: [{ kind: 'half-proficiency-unskilled' }],
    } as const;
    expect(mapEffects(table)).toEqual([
      { id: 'alert', effects: [{ kind: 'initiative', add: 'proficiency' }] },
      { id: 'barbarian-rage', effects: [{ kind: 'max-hp', perLevel: 1, scope: 'class' }] },
      { id: 'trance', effects: [{ kind: 'half-proficiency-unskilled' }] },
    ]);
  });

  it('has none without a fix', () => {
    expect(mapEffects({})).toEqual([]);
  });
});
