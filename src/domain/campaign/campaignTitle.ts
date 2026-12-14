import { trimSpaces } from '../shared/trimSpaces';

export const MAX_CAMPAIGN_TITLE_LENGTH = 80;

export type CampaignTitleIssue = 'empty' | 'too_long';

export type CampaignTitleCheck =
  | { ok: true; title: string }
  | { ok: false; issue: CampaignTitleIssue };

/** Trims the spaces around a title (only spaces, as `btrim` does) and checks the length the database allows, counted in characters. */
export function checkCampaignTitle(raw: string): CampaignTitleCheck {
  const title = trimSpaces(raw);
  if (title === '') return { ok: false, issue: 'empty' };
  if ([...title].length > MAX_CAMPAIGN_TITLE_LENGTH) return { ok: false, issue: 'too_long' };
  return { ok: true, title };
}
