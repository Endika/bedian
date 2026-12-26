import type { HomebrewRuling } from '../../domain/mechanics/homebrewAtTable';
import type { SeatResult } from './CampaignSeats';

export type CharacterRuling = HomebrewRuling & { readonly characterId: string };

export type HomebrewRulings = {
  list(campaignId: string): Promise<SeatResult<readonly CharacterRuling[]>>;
  /**
   * Replaces the earlier decision. Gm only, else `forbidden`; a character that does not play there
   * is `invalid`.
   */
  rule(campaignId: string, ruling: CharacterRuling): Promise<SeatResult<null>>;
};
