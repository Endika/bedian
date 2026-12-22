import type { HomebrewItem } from '../../domain/character/Homebrew';
import type { SeatResult } from './CampaignSeats';

/** Something a game master made for a character, until its owner takes it. */
export type HomebrewGrant = { readonly id: string; readonly item: HomebrewItem };

/** What game masters give to characters that are not theirs: only the owner writes a sheet, so it waits for them. */
export type HomebrewGrants = {
  /**
   * Gives an item to a character of a table, where it is accepted from then on. Only the gm may, or it is
   * `forbidden`; a character that does not play there is `invalid`, and one with too many to take, `too_many`.
   */
  grant(campaignId: string, characterId: string, item: HomebrewItem): Promise<SeatResult<null>>;
  /** What waits for a character of the person. */
  waiting(characterId: string): Promise<SeatResult<readonly HomebrewGrant[]>>;
  /** It is on the sheet now, or it is not wanted. */
  close(grantId: string): Promise<SeatResult<null>>;
};
