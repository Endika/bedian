import { describe, expect, it } from 'vitest';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import { SRD_TRAPS } from '../../../../src/domain/board/secrets/srdTraps';
import { simpleMap } from '../mapFixtures';

describe('the traps of the SRD', () => {
  it('are the three that have a single saving throw, by the numbers of the text', () => {
    expect(
      SRD_TRAPS.map(({ id, dc, trap }) => [
        id,
        dc,
        trap.dc,
        trap.abilityId,
        trap.damage,
        trap.damageTypeId,
        trap.halfOnSuccess,
        trap.conditionId,
        trap.rearms,
      ]),
    ).toStrictEqual([
      ['collapsing-roof', 11, 13, 'dex', '2d10', 'bludgeoning', true, null, false],
      ['falling-net', 11, 10, 'dex', null, null, false, 'restrained', false],
      ['fire-casting-statue', 15, 15, 'dex', '2d10', 'fire', true, null, true],
    ]);
  });

  it('are each a trap that a map accepts, with a name and the skill that detects it', () => {
    for (const { id, name, dc, skillId, trap } of SRD_TRAPS) {
      expect(name.length).toBeGreaterThan(0);
      expect(skillId).toBe('perception');
      expect(() =>
        assertGridMap(
          simpleMap({ zones: [{ id, kind: 'trap', name, dc, skillId, cells: [0], trap }] }),
        ),
      ).not.toThrow();
    }
  });
});
