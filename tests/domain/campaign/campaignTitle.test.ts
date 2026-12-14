import { describe, expect, test } from 'vitest';
import {
  checkCampaignTitle,
  MAX_CAMPAIGN_TITLE_LENGTH,
} from '../../../src/domain/campaign/campaignTitle';

describe('checkCampaignTitle', () => {
  test('the limit is 80', () => {
    expect(MAX_CAMPAIGN_TITLE_LENGTH).toBe(80);
  });

  test('keeps a title and trims the spaces around it, not those inside', () => {
    expect(checkCampaignTitle('  La  mina perdida ')).toStrictEqual({
      ok: true,
      title: 'La  mina perdida',
    });
    expect(checkCampaignTitle(' La mina   ')).toStrictEqual({ ok: true, title: 'La mina' });
  });

  test('an empty title or one of spaces is empty', () => {
    expect(checkCampaignTitle('')).toStrictEqual({ ok: false, issue: 'empty' });
    expect(checkCampaignTitle('   ')).toStrictEqual({ ok: false, issue: 'empty' });
  });

  test('80 characters fit and 81 do not', () => {
    expect(checkCampaignTitle('a'.repeat(80))).toStrictEqual({ ok: true, title: 'a'.repeat(80) });
    expect(checkCampaignTitle('a'.repeat(81))).toStrictEqual({ ok: false, issue: 'too_long' });
  });

  test('the length is measured after trimming', () => {
    expect(checkCampaignTitle(` ${'a'.repeat(80)} `)).toHaveProperty('ok', true);
  });

  test('characters outside the basic plane count once', () => {
    expect(checkCampaignTitle('🐉'.repeat(80))).toHaveProperty('ok', true);
    expect(checkCampaignTitle('🐉'.repeat(81))).toHaveProperty('ok', false);
  });

  test('other whitespace is kept, as the database keeps it', () => {
    expect(checkCampaignTitle('\tx')).toStrictEqual({ ok: true, title: '\tx' });
  });
});
