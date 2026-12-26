import type { TableSettings } from '../../domain/campaign/tableSettings';

/** Per person, sandbox included; the database enforces the same figure. */
export const CAMPAIGN_LIMIT = 20;

export type CampaignStoreError = 'too_many' | 'invalid' | 'forbidden' | 'network' | 'unknown';

export type CampaignResult<T> = { ok: true; value: T } | { ok: false; error: CampaignStoreError };

export type CampaignSettings = TableSettings & {
  allowPhysicalDice: boolean;
  role: CampaignRole;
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

export type CampaignSummary = {
  id: string;
  title: string;
  kind: CampaignKind;
  role: CampaignRole;
  memberCount: number;
  createdAt: string;
  ended: boolean;
};

export type ExportedCampaign = Campaign &
  TableSettings & {
    role: CampaignRole;
    memberCount: number;
    ownedByYou: boolean;
  };

/** Someone else's campaign answers the same as a missing one. */
export type CampaignAccess = {
  /** Same campaign even on concurrent calls; the profile only counts the first time. */
  ensureSandbox(profileId: string): Promise<CampaignResult<Campaign>>;
  /** Title trimmed, 1 to 80 characters, else `invalid`; past the limit `too_many`. */
  create(title: string): Promise<CampaignResult<Campaign>>;
  listMine(): Promise<CampaignResult<readonly CampaignSummary[]>>;
  getSettings(campaignId: string): Promise<CampaignResult<CampaignSettings>>;
  /** Gm only, else `forbidden`. Existing rolls are never touched. */
  setPhysicalDice(campaignId: string, allowed: boolean): Promise<CampaignResult<CampaignSettings>>;
  /** Gm only, else `forbidden`; refused values are `invalid`. */
  setTableSettings(
    campaignId: string,
    settings: TableSettings,
  ): Promise<CampaignResult<CampaignSettings>>;
  /** Only its creator, else `forbidden`. */
  deleteCampaign(campaignId: string): Promise<CampaignResult<null>>;
  /** Players only; the gm gets `forbidden`. Coming back takes a new invitation. */
  leaveCampaign(campaignId: string): Promise<CampaignResult<null>>;
  exportAll(): Promise<CampaignResult<readonly ExportedCampaign[]>>;
};
