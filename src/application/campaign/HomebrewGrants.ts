import type { HomebrewItem } from '../../domain/character/Homebrew';
import type { SeatResult } from './CampaignSeats';

export type HomebrewGrant = { readonly id: string; readonly item: HomebrewItem };

/** Only the owner writes a sheet, so the gift waits for them. */
export type HomebrewGrants = {
  /**
   * Gm only, else `forbidden`; a character that does not play there is `invalid`; `too_many`
   * pending.
   */
  grant(campaignId: string, characterId: string, item: HomebrewItem): Promise<SeatResult<null>>;
  waiting(characterId: string): Promise<SeatResult<readonly HomebrewGrant[]>>;
  close(grantId: string): Promise<SeatResult<null>>;
};
