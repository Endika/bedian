import { describe, expect, it } from 'vitest';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import { computeVisibility } from '../../../../src/domain/board/visibility/computeVisibility';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import { benchScenario, bigScenario } from './benchScenario';

const RUNS = 15;

describe('the 40 by 30 scenario', () => {
  it('is a valid map with four viewers and four lights', () => {
    const { map, viewers, lights } = benchScenario();
    expect(() => assertGridMap(map)).not.toThrow();
    expect([map.width, map.height, viewers.length, lights.length]).toEqual([40, 30, 4, 4]);
  });

  it('shows rooms, not the whole map, to the group', () => {
    const { map, viewers, lights } = benchScenario();
    const result = computeVisibility(map, viewers, lights, srdVision);
    const inSight = result.inSight.filter(Boolean).length;
    expect(inSight).toBeGreaterThan(200);
    expect(inSight).toBeLessThan(1000);
    expect(result.light).toContain('bright');
    expect(result.light).toContain('dark');
  });

  it('is a valid biggest map with six viewers and ten lights, two of them carried', () => {
    const { map, viewers, lights } = bigScenario();
    expect(() => assertGridMap(map)).not.toThrow();
    expect([map.width, map.height, viewers.length, lights.length]).toEqual([60, 60, 6, 10]);
    expect(lights.filter((light) => light.tokenId !== null)).toHaveLength(2);
  });

  it.each([
    ['40 by 30 with rooms', benchScenario, 50],
    ['60 by 60 open', bigScenario, 250],
  ])('computes %s in under %i ms, even on a slow machine', (_name, scenario, budget) => {
    const { map, viewers, lights } = scenario();
    computeVisibility(map, viewers, lights, srdVision);
    const timings = Array.from({ length: RUNS }, () => {
      const start = performance.now();
      computeVisibility(map, viewers, lights, srdVision);
      return performance.now() - start;
    });
    // Under mutation the code is instrumented and slow; the scenario is still computed.
    const limit = process.env.MUTATION_RUN ? Number.POSITIVE_INFINITY : budget;
    expect(Math.min(...timings)).toBeLessThan(limit);
  });
});
