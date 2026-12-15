import { describe, expect, test } from 'vitest';
import type { ViewAnswer } from '../../../../src/application/board/BoardGateway';
import { newestView } from '../../../../src/application/board/table/newestView';
import { emptyFog } from '../../../../src/domain/board/fog/FogMemory';
import { openMap } from '../../../domain/board/moveFixtures';

const view = (version: number, viewer = 'party'): ViewAnswer => ({
  version,
  viewer,
  map: openMap(5, 5),
  fog: emptyFog(5, 5),
  tokens: [],
  viewers: [],
});

describe('the view to keep', () => {
  test('is the first answer when there is none yet', () => {
    const first = view(3);
    expect(newestView(null, first)).toBe(first);
  });

  test('is the newer one when it arrives in order', () => {
    const next = view(4);
    expect(newestView(view(3), next)).toBe(next);
  });

  test('stays the one held when an older answer comes back late', () => {
    const held = view(5);
    expect(newestView(held, view(4))).toBe(held);
  });

  test('is the one that arrives when the versions are the same', () => {
    const later = view(5, 'later');
    expect(newestView(view(5, 'first'), later)).toBe(later);
  });
});
