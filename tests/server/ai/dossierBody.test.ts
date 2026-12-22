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

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';

const body = (over: Record<string, unknown> = {}) => ({
  campaignId: CAMPAIGN,
  request: 'Un pantano.',
  players: { count: 2, levels: [1, 2] },
  ...over,
});

describe('a body that is valid', () => {
  test('is read with only the fields it knows', () => {
    expect(parseDossierBody({ ...body(), extra: 1 })).toStrictEqual({
      campaignId: CAMPAIGN,
      request: 'Un pantano.',
      players: { count: 2, levels: [1, 2] },
    });
  });

  test('has no say on the profile or the table: the campaign holds them, so they are left out', () => {
    expect(
      parseDossierBody({
        ...body(),
        profileId: 'otro',
        tableSettings: { playMode: 'nada', lines: [] },
      }),
    ).toStrictEqual({
      campaignId: CAMPAIGN,
      request: 'Un pantano.',
      players: { count: 2, levels: [1, 2] },
    });
  });

  test('has a campaign id with letters in lowercase', () => {
    expect(
      parseDossierBody(body({ campaignId: 'ABCDEF01-2345-4ABC-8DEF-ABCDEF012345' }))?.campaignId,
    ).toBe('abcdef01-2345-4abc-8def-abcdef012345');
  });

  test('has the campaign id in lowercase and the request without the spaces around it', () => {
    const parsed = parseDossierBody(
      body({ campaignId: CAMPAIGN.toUpperCase(), request: '  Un pantano.\n' }),
    );
    expect(parsed?.campaignId).toBe(CAMPAIGN);
    expect(parsed?.request).toBe('Un pantano.');
  });

  test('accepts a table of one', () => {
    expect(parseDossierBody(body({ players: { count: 1, levels: [1] } }))?.players).toStrictEqual({
      count: 1,
      levels: [1],
    });
  });

  test('accepts the limits exactly', () => {
    const limits = {
      request: 'a'.repeat(MAX_REQUEST_LENGTH),
      players: {
        count: MAX_PLAYERS,
        levels: Array.from({ length: MAX_PLAYERS }, (_, i) =>
          i % 2 === 0 ? 1 : MAX_CHARACTER_LEVEL,
        ),
      },
    };
    expect(parseDossierBody(body(limits))).not.toBeNull();
    expect(parseDossierBody(body({ request: '🐸'.repeat(MAX_REQUEST_LENGTH) }))).not.toBeNull();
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

describe('a body that is refused', () => {
  const refused = (name: string, value: unknown) =>
    test(name, () => expect(parseDossierBody(value)).toBeNull());

  refused('when it is not an object', 'x');
  refused('when it is null', null);
  refused('when it is a list', [body()]);
  refused('for a campaign id that is not a UUID', body({ campaignId: 'c' }));
  refused('for no campaign id', body({ campaignId: undefined }));

  describe('request', () => {
    refused('missing', body({ request: undefined }));
    refused('not text', body({ request: 5 }));
    refused('blank', body({ request: ' \n ' }));
    refused('over the limit', body({ request: 'a'.repeat(MAX_REQUEST_LENGTH + 1) }));
    refused('with a control character', body({ request: 'a\u0007' }));
    refused('with a bidirectional control', body({ request: 'a‮' }));
  });

  describe('players', () => {
    refused('missing', body({ players: undefined }));
    refused('not an object', body({ players: [] }));
    refused('with no count', body({ players: { levels: [1] } }));
    refused('with a count that is not a number', body({ players: { count: '1', levels: [1] } }));
    refused('with a count that is not whole', body({ players: { count: 1.5, levels: [1] } }));
    refused('with no players', body({ players: { count: 0, levels: [] } }));
    refused(
      'with too many players',
      body({ players: { count: MAX_PLAYERS + 1, levels: Array(MAX_PLAYERS + 1).fill(1) } }),
    );
    refused('with levels that are not a list', body({ players: { count: 1, levels: 1 } }));
    refused('with fewer levels than players', body({ players: { count: 2, levels: [1] } }));
    refused('with more levels than players', body({ players: { count: 1, levels: [1, 1] } }));
    refused('with a level below 1', body({ players: { count: 1, levels: [0] } }));
    refused(
      'with a level above the maximum',
      body({ players: { count: 1, levels: [MAX_CHARACTER_LEVEL + 1] } }),
    );
    refused(
      'with a valid level before an invalid one',
      body({ players: { count: 2, levels: [1, 0] } }),
    );
    refused(
      'with an invalid level before a valid one',
      body({ players: { count: 2, levels: [21, 1] } }),
    );
    refused('with a level that is not whole', body({ players: { count: 1, levels: [2.5] } }));
    refused('with a level that is not a number', body({ players: { count: 1, levels: ['2'] } }));
  });
});
