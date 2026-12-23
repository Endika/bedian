import { describe, expect, test } from 'vitest';
import {
  checkCampaignTitle,
  MAX_CAMPAIGN_TITLE_LENGTH,
} from '../../../src/domain/campaign/campaignTitle';

describe('checkCampaignTitle', () => {
  test('the limit is 80', () => {
    expect(MAX_CAMPAIGN_TITLE_LENGTH).toBe(80);
  });

  test('an empty title or one of spaces is empty', () => {
    expect(checkCampaignTitle('')).toStrictEqual({ ok: false, issue: 'empty' });
    expect(checkCampaignTitle('   ')).toStrictEqual({ ok: false, issue: 'empty' });
  });

  test('80 characters fit and 81 do not', () => {
    expect(checkCampaignTitle('a'.repeat(80))).toStrictEqual({ ok: true, title: 'a'.repeat(80) });
    expect(checkCampaignTitle('a'.repeat(81))).toStrictEqual({ ok: false, issue: 'too_long' });
  });
});
