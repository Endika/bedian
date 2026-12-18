import { describe, expect, test } from 'vitest';
import type { SeatError } from '../../../../src/application/campaign/CampaignSeats';
import {
  companionDraftMessage,
  companionSaveMessage,
} from '../../../../src/application/campaign/companionTable/companionMessages';
import type { WriterError } from '../../../../src/application/campaign/dossier/CampaignWriter';

const WRITER: WriterError[] = [
  'invalid_request',
  'not_found',
  'out_of_budget',
  'unavailable',
  'invalid_reply',
  'timeout',
  'invalid_draft',
  'not_configured',
  'bridge_down',
  'network',
  'unknown',
];

describe('companionDraftMessage', () => {
  test('says each failure in its own words, without naming the dossier or any tool', () => {
    const messages = WRITER.map((error) => companionDraftMessage({ ok: false, error }));
    expect(
      new Set(
        messages.filter((_, i) => WRITER[i] !== 'invalid_reply' && WRITER[i] !== 'bridge_down'),
      ).size,
    ).toBe(9);
    for (const message of messages) expect(message).not.toMatch(/dosier|modelo|Bedrock|Claude/i);
  });

  test('tells which spend cap was reached', () => {
    const daily = companionDraftMessage({ ok: false, error: 'out_of_budget', scope: 'daily' });
    const monthly = companionDraftMessage({ ok: false, error: 'out_of_budget', scope: 'monthly' });
    const unknown = companionDraftMessage({ ok: false, error: 'out_of_budget' });
    expect(daily).toMatch(/hoy/);
    expect(monthly).toMatch(/este mes/);
    expect(new Set([daily, monthly, unknown]).size).toBe(3);
  });
});

describe('companionSaveMessage', () => {
  test.each([
    ['forbidden', /quien dirige/],
    ['invalid', /No se ha podido guardar/],
    ['too_many', /completa/],
  ] satisfies [SeatError, RegExp][])('says %s', (error, pattern) => {
    expect(companionSaveMessage(error)).toMatch(pattern);
  });

  test('has a message for every seat error', () => {
    for (const error of ['invalid_invitation', 'own_campaign', 'network', 'unknown'] as const) {
      expect(companionSaveMessage(error)).not.toBe('');
    }
  });
});
