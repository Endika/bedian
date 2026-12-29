import { describe, expect, test } from 'vitest';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { momentOf } from '../../../src/application/feedback/moment';
import { readMoment } from '../../../src/application/feedback/readMoment';
import type { Seen } from '../../../src/application/feedback/recorder';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import { openMap } from '../../domain/board/moveFixtures';

const place = {
  path: '/bedian/campanas/c1/mesa',
  version: '1.2.3',
  browser: 'Firefox',
  screen: { width: 390, height: 844 },
  at: '2026-12-29T10:00:00.000Z',
};
const call = { at: place.at, what: '/gm', action: 'advance', status: 502, ms: 9, error: 'timeout' };
const error = { at: place.at, text: 'TypeError: x' };
const row = (seq: number, kind: string, body: object) => ({
  seq,
  actor_kind: 'ai_gm',
  actor_user_id: null,
  actor_seat_id: null,
  kind,
  visibility: 'all',
  body,
  created_at: place.at,
});
const map = openMap(6, 4);
const seen: Seen = {
  calls: [call],
  errors: [error],
  campaignId: 'c1',
  board: {
    version: 7,
    viewer: 'party',
    map: packMap(map),
    backgroundAssetId: null,
    fog: encodeFog(emptyFog(map.width, map.height)),
    tokens: [],
    viewers: ['party'],
  },
  combat: { combat: { round: 3 } },
  lines: [row(1, 'narration', { text: 'Llueve.' })],
};
const small = { ...place, calls: [call], errors: [error] };
const heavy = 'x'.repeat(380_001);

describe('what is sent of the moment', () => {
  test('is everything at a table', () => {
    expect(momentOf(place, seen)).toStrictEqual({ ...place, ...seen });
  });

  test('has nothing of the last table away from it', () => {
    const home = { ...place, path: '/bedian/' };
    expect(momentOf(home, seen)).toStrictEqual({ ...small, path: '/bedian/' });
  });

  test('leaves out the diary first, and then the board, when it does not fit', () => {
    const long = { ...seen, lines: [{ seq: 1, heavy }] };
    expect(momentOf(place, long)).toStrictEqual({ ...small, campaignId: 'c1', board: seen.board });
    expect(momentOf(place, { ...long, board: 'ñ'.repeat(200_000) })).toStrictEqual({
      ...small,
      campaignId: 'c1',
    });
  });

  test('may be 380 kB and no more', () => {
    const of = (length: number) => momentOf(place, { ...seen, combat: 'x'.repeat(length) });
    const spare = 380_000 - JSON.stringify(of(0)).length;
    expect(of(spare)).toHaveProperty('combat');
    expect(of(spare + 1)).not.toHaveProperty('combat');
  });
});

describe('what is read of it', () => {
  test('is the board, the round and the diary, as they were', () => {
    const stored = JSON.parse(JSON.stringify(momentOf(place, seen)));
    const told = readMoment(stored);
    expect(told).toMatchObject({
      ...small,
      round: 3,
      diary: [{ seq: 1, text: 'narration: Llueve.' }],
    });
    expect(told?.view).toMatchObject({ version: 7, viewer: 'party', map: { width: map.width } });
  });

  test('is less away from a table', () => {
    const stored = JSON.parse(JSON.stringify(momentOf({ ...place, path: '/' }, seen)));
    expect(readMoment(stored)).toStrictEqual({
      ...small,
      path: '/',
      view: null,
      round: null,
      diary: [],
    });
  });

  test('has what a line without words says, and skips one of a version it does not know', () => {
    const lines = [row(1, 'session', { step: 'start', number: 2 }), row(2, 'dance', {})];
    expect(readMoment({ ...small, lines })?.diary).toStrictEqual([
      { seq: 1, text: 'session: {"step":"start","number":2}' },
    ]);
  });

  test('is nothing when nothing was sent or it is something else', () => {
    expect(readMoment(null)).toBeNull();
    expect(readMoment({ ...small, screen: {} })).toBeNull();
  });
});
