import type { HomebrewRuling } from '../../domain/mechanics/homebrewAtTable';
import type { SeatResult } from './CampaignSeats';

export type CharacterRuling = HomebrewRuling & { readonly characterId: string };

/** What the game master of each table decides about the homebrew items its characters bring. */
export type HomebrewRulings = {
  /** Every decision of a table the person belongs to; none for any other. */
  list(campaignId: string): Promise<SeatResult<readonly CharacterRuling[]>>;
  /**
   * Decides on an item, in place of what was decided before. Only the gm of the table may, or it is
   * `forbidden`; a character that does not play there is `invalid`.
   */
  rule(campaignId: string, ruling: CharacterRuling): Promise<SeatResult<null>>;
};
