import { describe, expect, test } from 'vitest';
import { diagnoseProbe } from '../../../src/server/assets/probe';

describe('diagnoseProbe', () => {
  test.each([200, 204, 299])('a %i is fine', (status) => {
    expect(diagnoseProbe(status, null)).toStrictEqual({ ok: true });
  });

  test('no answer at all points at the account', () => {
    expect(diagnoseProbe(null, null)).toStrictEqual({ ok: false, problem: 'R2_ACCOUNT_ID' });
    expect(diagnoseProbe(null, 'NoSuchBucket')).toStrictEqual({
      ok: false,
      problem: 'R2_ACCOUNT_ID',
    });
  });

  test.each([
    ['InvalidAccessKeyId', 'R2_ACCESS_KEY_ID'],
    ['SignatureDoesNotMatch', 'R2_SECRET_ACCESS_KEY'],
    ['NoSuchBucket', 'R2_BUCKET'],
  ])('the code %s points at %s', (code, problem) => {
    expect(diagnoseProbe(403, code)).toStrictEqual({ ok: false, problem });
  });

  test('an answer it does not know is unknown, whatever the status', () => {
    for (const status of [199, 300, 403, 404, 500]) {
      expect(diagnoseProbe(status, null)).toStrictEqual({ ok: false, problem: 'unknown' });
      expect(diagnoseProbe(status, 'AccessDenied')).toStrictEqual({
        ok: false,
        problem: 'unknown',
      });
    }
  });
});
