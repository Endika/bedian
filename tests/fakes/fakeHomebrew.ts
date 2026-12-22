import type { SeatError } from '../../src/application/campaign/CampaignSeats';
import type {
  CharacterRuling,
  HomebrewRulings,
} from '../../src/application/campaign/HomebrewRulings';

/** The decisions of one table; `fail` makes the next calls answer an error. */
export function createFakeHomebrew(
  initial: readonly CharacterRuling[] = [],
): HomebrewRulings & { rulings: CharacterRuling[]; fail(error: SeatError | null): void } {
  const rulings = [...initial];
  let failure: SeatError | null = null;
  return {
    rulings,
    fail: (error) => {
      failure = error;
    },
    list: async () => (failure ? { ok: false, error: failure } : { ok: true, value: [...rulings] }),
    rule: async (_campaignId, ruling) => {
      if (failure) return { ok: false, error: failure };
      const at = rulings.findIndex(
        (one) => one.characterId === ruling.characterId && one.itemId === ruling.itemId,
      );
      if (at >= 0) rulings.splice(at, 1);
      rulings.push(ruling);
      return { ok: true, value: null };
    },
  };
}
