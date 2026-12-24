import type { TableSettings } from '../../domain/campaign/tableSettings';

/** At most this many campaigns per person, the sandbox included; the database enforces the same figure. */
export const CAMPAIGN_LIMIT = 20;

export type CampaignStoreError = 'too_many' | 'invalid' | 'forbidden' | 'network' | 'unknown';

export type CampaignResult<T> = { ok: true; value: T } | { ok: false; error: CampaignStoreError };

/** What a table lets its members do; every member reads it, only the gm changes it. */
export type CampaignSettings = TableSettings & {
  /** Whether members may write down what real dice showed. Off until the gm turns it on. */
  allowPhysicalDice: boolean;
  /** What the person is at this table. */
  role: CampaignRole;
  /** Who directs the table, unless the AI does. */
  gmId: string;
};

export type CampaignKind = 'sandbox' | 'campaign';

export type CampaignRole = 'gm' | 'player';

export type Campaign = {
  id: string;
  title: string;
  profileId: string;
  kind: CampaignKind;
  createdAt: string;
};

/** A campaign as the list of the person's tables shows it. */
export type CampaignSummary = {
  id: string;
  title: string;
  kind: CampaignKind;
  /** What the person is at this table. */
  role: CampaignRole;
  memberCount: number;
  createdAt: string;
  /** Whether its adventure is over; another session opens it again. */
  ended: boolean;
};

/** A campaign as the export of the person's own data shows it: nothing about the other members but how many they are. */
export type ExportedCampaign = Campaign &
  TableSettings & {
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
  /**
   * Makes a campaign with the person as its gm. The title is trimmed and must be 1 to 80 characters,
   * or the answer is `invalid`; past the limit, `too_many`.
   */
  create(title: string): Promise<CampaignResult<Campaign>>;
  /** The campaigns the person belongs to, the sandbox first and then the newest. */
  listMine(): Promise<CampaignResult<readonly CampaignSummary[]>>;
  /** The settings of a campaign the person belongs to; for any other, `forbidden`. */
  getSettings(campaignId: string): Promise<CampaignResult<CampaignSettings>>;
  /** Only a gm of the campaign may; for anyone else, `forbidden`. Existing rolls are never touched. */
  setPhysicalDice(campaignId: string, allowed: boolean): Promise<CampaignResult<CampaignSettings>>;
  /** Only a gm of the campaign may; for anyone else, `forbidden`. Values the table refuses are `invalid`. */
  setTableSettings(
    campaignId: string,
    settings: TableSettings,
  ): Promise<CampaignResult<CampaignSettings>>;
  /**
   * Deletes the campaign with everything in it, for every member. Only the person who made it may; for
   * anyone else, or for one that is not there, `forbidden`.
   */
  deleteCampaign(campaignId: string): Promise<CampaignResult<null>>;
  /**
   * The person leaves the campaign: it is no longer theirs and it goes on for the rest, so coming back takes
   * a new invitation. Only a player may; the gm gets `forbidden`, for they delete instead.
   */
  leaveCampaign(campaignId: string): Promise<CampaignResult<null>>;
  /** Every campaign the person belongs to, for the export of their data. */
  exportAll(): Promise<CampaignResult<readonly ExportedCampaign[]>>;
};
