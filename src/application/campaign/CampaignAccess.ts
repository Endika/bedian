/** At most this many campaigns per person, the sandbox included; the database enforces the same figure. */
export const CAMPAIGN_LIMIT = 20;

export type CampaignStoreError = 'too_many' | 'invalid' | 'network' | 'unknown';

export type CampaignResult<T> = { ok: true; value: T } | { ok: false; error: CampaignStoreError };

export type CampaignKind = 'sandbox' | 'campaign';

export type CampaignRole = 'gm' | 'player';

export type Campaign = {
  id: string;
  title: string;
  profileId: string;
  kind: CampaignKind;
  createdAt: string;
};

/** A campaign as the export of the person's own data shows it: nothing about the other members but how many they are. */
export type ExportedCampaign = Campaign & {
  role: CampaignRole;
  memberCount: number;
  ownedByYou: boolean;
};

/**
 * The campaigns of the signed in person. A campaign is visible to its members only; asking for
 * what belongs to someone else gives the same answer as asking for something that does not exist.
 */
export type CampaignAccess = {
  /**
   * The person's test table, created on first use with them as its gm. Asking again, even at the
   * same time, returns the same campaign: the profile only counts the first time.
   */
  ensureSandbox(profileId: string): Promise<CampaignResult<Campaign>>;
  /** Every campaign the person belongs to, for the export of their data. */
  exportAll(): Promise<CampaignResult<readonly ExportedCampaign[]>>;
};
