import { describe, expect, test } from 'vitest';
import {
  DRAFT_ACTION,
  MAX_CHARACTER_LEVEL,
  MAX_PLAYERS,
  MAX_REQUEST_LENGTH,
} from '../../../src/domain/campaign/dossier/draftRequest';
import { MAX_DOSSIER_BYTES } from '../../../src/domain/campaign/dossier/parseDossier';
import { parseDossierBody } from '../../../src/server/ai/dossierBody';
import { MAX_BODY_BYTES } from '../../../src/server/ai/gmHttp';
import { asJson, makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { slipsThrough } from '../slipsThrough';

const SENT = 'A0000000-0000-4000-8000-000000000001';
const CAMPAIGN = SENT.toLowerCase();

const body = (over: Record<string, unknown> = {}) => ({
  campaignId: CAMPAIGN,
  request: 'Un pantano.',
  players: { count: 2, levels: [1, 2] },
  ...over,
});

describe('a body that is valid', () => {
  test('is read with only the fields it knows, so it has no say on the rules', () => {
    const sent = body({ campaignId: SENT, request: '  Un pantano.\n', profileId: 'otro' });
    expect(parseDossierBody(sent)).toStrictEqual(body());
  });

  test('is of a table from one player to the most there are', () => {
    const table = (count: number, level: number) => ({ count, levels: Array(count).fill(level) });
    expect(parseDossierBody(body({ players: table(1, 1) }))?.players).toStrictEqual(table(1, 1));
    const request = '🐸'.repeat(MAX_REQUEST_LENGTH);
    const players = table(MAX_PLAYERS, MAX_CHARACTER_LEVEL);
    expect(parseDossierBody(body({ request, players }))).not.toBeNull();
  });

  test('is refused for one field that is wrong', () => {
    const levels = Array(MAX_PLAYERS + 1).fill(1);
    expect(
      slipsThrough(parseDossierBody, body(), {
        campaignId: ['x'],
        request: [' ', 5, undefined, 'a\u0007', 'a'.repeat(MAX_REQUEST_LENGTH + 1)],
        players: [
          undefined,
          { count: 0, levels: [] },
          { count: MAX_PLAYERS + 1, levels },
          { count: 1, levels: [1, 1] },
          { count: 2, levels: [1, 0] },
          { count: 1, levels: [MAX_CHARACTER_LEVEL + 1] },
        ],
      }),
    ).toStrictEqual([]);
  });
});

describe('the size of a body', () => {
  test('of the longest request, for the biggest table and dossier, fits the limit of the function', () => {
    const longest = JSON.stringify({
      action: DRAFT_ACTION,
      ...body({
        request: '🐸'.repeat(MAX_REQUEST_LENGTH),
        players: {
          count: MAX_PLAYERS,
          levels: Array(MAX_PLAYERS).fill(MAX_CHARACTER_LEVEL),
        },
        dossier: '',
      }),
    });
    expect(new TextEncoder().encode(longest).length + MAX_DOSSIER_BYTES).toBeLessThanOrEqual(
      MAX_BODY_BYTES,
    );
  });
});

describe('a body with a dossier to complete', () => {
  test('is read with it, cleaned, even with blanks where a finished one needs a text', () => {
    const dossier = { ...makeDossier(), title: '', premise: '  Una mina. ' };
    expect(parseDossierBody(body({ dossier: { ...dossier, extra: 1 } }))).toStrictEqual({
      ...body(),
      dossier: { ...dossier, premise: 'Una mina.' },
    });
  });

  test('may have a blank request, but not a missing one', () => {
    expect(parseDossierBody(body({ request: ' ', dossier: asJson() }))?.request).toBe('');
    expect(parseDossierBody(body({ request: undefined, dossier: asJson() }))).toBeNull();
  });

  test.each([[null], ['x'], [{}], [{ ...asJson(), title: 'a'.repeat(81) }]])(
    'is refused when that is not one: %j',
    (dossier) => {
      expect(parseDossierBody(body({ dossier }))).toBeNull();
    },
  );
});
