import { describe, expect, test } from 'vitest';
import { srdMaxHitPoints } from '../../../../src/domain/mechanics/srd/sheetHitPoints';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import { full } from '../../../application/ai/contextFixtures';
import { makeCharacter } from '../../character/characterFixtures';

describe('srdMaxHitPoints', () => {
  test('is the maximum the sheet derives', () => {
    const character = makeCharacter();
    expect(srdMaxHitPoints(character, full)).toBe(
      srdDerivation.derive(character, full).maxHitPoints,
    );
  });
});
