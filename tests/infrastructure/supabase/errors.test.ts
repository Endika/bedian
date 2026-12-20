import { describe, expect, test } from 'vitest';
import {
  isExistingAccountError,
  mapAuthError,
  mapBoardDeleteError,
  mapCampaignError,
  mapCharacterError,
  mapDossierError,
  mapInviteError,
  mapMapError,
  mapNetworkError,
  mapSeatError,
} from '../../../src/infrastructure/supabase/errors';

const retryable = { name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed' };
const postgrestFetch = { message: 'TypeError: Failed to fetch', code: '' };

describe('mapAuthError', () => {
  test('maps invalid credentials', () => {
    expect(mapAuthError({ status: 400, code: 'invalid_credentials' })).toBe('invalid_credentials');
  });

  test('maps an unconfirmed email', () => {
    expect(mapAuthError({ status: 400, code: 'email_not_confirmed' })).toBe('email_not_confirmed');
  });

  test('maps the rate limits to too many requests', () => {
    expect(mapAuthError({ code: 'over_email_send_rate_limit' })).toBe('too_many_requests');
    expect(mapAuthError({ code: 'over_request_rate_limit' })).toBe('too_many_requests');
  });

  test('maps password and session failures', () => {
    expect(mapAuthError({ code: 'same_password' })).toBe('same_password');
    expect(mapAuthError({ code: 'weak_password' })).toBe('weak_password');
    expect(mapAuthError({ code: 'session_not_found' })).toBe('session_expired');
    expect(mapAuthError({ name: 'AuthSessionMissingError' })).toBe('session_expired');
  });

  test('maps a fetch TypeError to network', () => {
    expect(mapAuthError(new TypeError('Failed to fetch'))).toBe('network');
  });

  test('maps the retryable fetch error of supabase to network', () => {
    expect(mapAuthError(retryable)).toBe('network');
  });

  test('maps a wrapped fetch failure message to network', () => {
    expect(mapAuthError(postgrestFetch)).toBe('network');
  });

  test('maps anything else to unknown', () => {
    expect(mapAuthError({ code: 'validation_failed' })).toBe('unknown');
    expect(mapAuthError({ message: 'boom' })).toBe('unknown');
    expect(mapAuthError({ name: 'Other', message: 12 })).toBe('unknown');
    expect(mapAuthError(new Error('boom'))).toBe('unknown');
  });

  test('copes with values that are not objects', () => {
    expect(mapAuthError(null)).toBe('unknown');
    expect(mapAuthError(undefined)).toBe('unknown');
    expect(mapAuthError('text')).toBe('unknown');
    expect(mapAuthError(42)).toBe('unknown');
  });
});

describe('mapNetworkError', () => {
  test('maps network failures', () => {
    expect(mapNetworkError(new TypeError('x'))).toBe('network');
    expect(mapNetworkError(retryable)).toBe('network');
    expect(mapNetworkError(postgrestFetch)).toBe('network');
  });

  test('maps everything else, row level security included, to unknown', () => {
    expect(mapNetworkError({ code: '42501', message: 'permission denied' })).toBe('unknown');
    expect(mapNetworkError(null)).toBe('unknown');
  });
});

describe('mapBoardDeleteError', () => {
  test("a board that is not there, or not the person's to delete, is the same answer", () => {
    expect(mapBoardDeleteError({ code: 'P0002', message: 'no such board' })).toBe(
      'board_not_found',
    );
  });

  test('maps network failures, and everything else to unknown', () => {
    expect(mapBoardDeleteError(new TypeError('x'))).toBe('network');
    expect(mapBoardDeleteError(retryable)).toBe('network');
    expect(mapBoardDeleteError({ code: '42501' })).toBe('unknown');
    expect(mapBoardDeleteError({ code: '40P01' })).toBe('unknown');
    expect(mapBoardDeleteError(null)).toBe('unknown');
  });
});

describe('mapCharacterError', () => {
  test('maps network failures', () => {
    expect(mapCharacterError(new TypeError('x'))).toBe('network');
    expect(mapCharacterError(postgrestFetch)).toBe('network');
  });

  test('maps a duplicated id to conflict', () => {
    expect(mapCharacterError({ code: '23505', message: 'duplicate key' })).toBe('conflict');
  });

  test('maps the limit per person to too_many', () => {
    expect(mapCharacterError({ code: '54000', message: 'character limit reached' })).toBe(
      'too_many',
    );
  });

  test('maps a broken check to invalid', () => {
    expect(mapCharacterError({ code: '23514', message: 'check violation' })).toBe('invalid');
  });

  test('maps everything else, row level security included, to unknown', () => {
    expect(mapCharacterError({ code: '42501', message: 'permission denied' })).toBe('unknown');
    expect(mapCharacterError(null)).toBe('unknown');
  });
});

describe('mapCampaignError', () => {
  test('maps network failures', () => {
    expect(mapCampaignError(new TypeError('x'))).toBe('network');
    expect(mapCampaignError(postgrestFetch)).toBe('network');
  });

  test('maps the limit per person to too_many', () => {
    expect(mapCampaignError({ code: '54000', message: 'campaign limit reached' })).toBe('too_many');
  });

  test('maps a broken check to invalid', () => {
    expect(mapCampaignError({ code: '23514', message: 'check violation' })).toBe('invalid');
  });

  test('maps the data exceptions, class 22, to invalid', () => {
    expect(mapCampaignError({ code: '22001' })).toBe('invalid');
    expect(mapCampaignError({ code: '22P02' })).toBe('invalid');
    expect(mapCampaignError({ code: '2' })).toBe('unknown');
    expect(mapCampaignError({ code: '12200' })).toBe('unknown');
    expect(mapCampaignError({ code: 22 })).toBe('unknown');
  });

  test('maps everything else, row level security included, to unknown', () => {
    expect(mapCampaignError({ code: '42501', message: 'permission denied' })).toBe('unknown');
    expect(mapCampaignError({ code: '23505', message: 'duplicate key' })).toBe('unknown');
    expect(mapCampaignError(null)).toBe('unknown');
  });
});

describe('isExistingAccountError', () => {
  test('recognises the codes of an already registered email', () => {
    expect(isExistingAccountError({ code: 'user_already_exists' })).toBe(true);
    expect(isExistingAccountError({ code: 'email_exists' })).toBe(true);
  });

  test('rejects other errors', () => {
    expect(isExistingAccountError({ code: 'weak_password' })).toBe(false);
    expect(isExistingAccountError(null)).toBe(false);
  });
});

describe('mapMapError', () => {
  test('maps like the characters do', () => {
    expect(mapMapError(new TypeError('x'))).toBe('network');
    expect(mapMapError({ code: '23505' })).toBe('conflict');
    expect(mapMapError({ code: '54000', message: 'map limit reached' })).toBe('too_many');
    expect(mapMapError({ code: '23514' })).toBe('invalid');
    expect(mapMapError({ code: '42501' })).toBe('unknown');
    expect(mapMapError(null)).toBe('unknown');
  });
});

describe('mapSeatError', () => {
  test('maps network failures', () => {
    expect(mapSeatError(new TypeError('x'))).toBe('network');
    expect(mapSeatError(postgrestFetch)).toBe('network');
  });

  test('maps every code the seat functions raise', () => {
    expect(mapSeatError({ code: '42501' })).toBe('forbidden');
    expect(mapSeatError({ code: '54000' })).toBe('too_many');
    expect(mapSeatError({ code: '23514' })).toBe('invalid');
    expect(mapSeatError({ code: '22023' })).toBe('invalid');
    expect(mapSeatError({ code: '22001' })).toBe('unknown');
    expect(mapSeatError({ code: 'XX000' })).toBe('unknown');
    expect(mapSeatError(null)).toBe('unknown');
  });
});

describe('mapDossierError', () => {
  test('maps network failures', () => {
    expect(mapDossierError(new TypeError('x'))).toBe('network');
    expect(mapDossierError(postgrestFetch)).toBe('network');
  });

  test('maps every code the dossier function raises', () => {
    expect(mapDossierError({ code: '42501' })).toBe('forbidden');
    expect(mapDossierError({ code: '40001' })).toBe('conflict');
    expect(mapDossierError({ code: '23514' })).toBe('invalid');
    expect(mapDossierError({ code: '22023' })).toBe('invalid');
    expect(mapDossierError({ code: '54000' })).toBe('unknown');
    expect(mapDossierError({ code: 'XX000' })).toBe('unknown');
    expect(mapDossierError(null)).toBe('unknown');
  });
});

describe('mapInviteError', () => {
  test('every refusal of an invitation is one answer', () => {
    expect(mapInviteError({ code: '22023' })).toBe('invalid_invitation');
    expect(mapInviteError({ code: '23514' })).toBe('invalid_invitation');
  });

  test('the gm of the table is told the invitation is to their own', () => {
    expect(mapInviteError({ code: 'BD001' })).toBe('own_campaign');
    expect(mapSeatError({ code: 'BD001' })).toBe('unknown');
  });

  test('the rest is as for any seat call', () => {
    expect(mapInviteError({ code: '42501' })).toBe('forbidden');
    expect(mapInviteError(new TypeError('x'))).toBe('network');
    expect(mapInviteError({ code: 'XX000' })).toBe('unknown');
  });
});
