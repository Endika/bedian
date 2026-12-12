import { describe, expect, test } from 'vitest';
import { ZONE_KINDS } from '../../../src/application/board/editor/entities';
import {
  isLightHidden,
  isZoneVisibleToPlayers,
  PLAYER_VISIBLE_ZONE_KINDS,
} from '../../../src/domain/board/privacy';
import { simpleMap } from './mapFixtures';

const base = simpleMap();
const token = {
  ...base.tokens[0],
  id: 'c',
  x: 4,
  y: 3,
  hidden: false,
} as (typeof base.tokens)[number];
const light = { ...base.lights[0], x: 0, y: 0, tokenId: null } as (typeof base.lights)[number];
const map = { ...base, tokens: [token], lights: [light] };

describe('what players may be shown', () => {
  test('no kind of zone is shown to them by default', () => {
    expect(PLAYER_VISIBLE_ZONE_KINDS).toEqual([]);
    for (const kind of ZONE_KINDS) expect(isZoneVisibleToPlayers({ kind })).toBe(false);
  });

  test('a light is hidden when the token that carries it is', () => {
    const hidden = { ...map, tokens: [{ ...token, hidden: true }] };
    expect(isLightHidden(hidden, { ...light, tokenId: 'c' })).toBe(true);
    expect(isLightHidden(map, { ...light, tokenId: 'c' })).toBe(false);
  });

  test('a fixed light is not hidden, nor one whose token is gone', () => {
    const hidden = { ...map, tokens: [{ ...token, hidden: true }] };
    expect(isLightHidden(hidden, light)).toBe(false);
    expect(isLightHidden(hidden, { ...light, tokenId: 'gone' })).toBe(false);
  });
});
