import type { SeatError } from '../../src/application/campaign/CampaignSeats';
import type { HomebrewGrant, HomebrewGrants } from '../../src/application/campaign/HomebrewGrants';
import type {
  CharacterRuling,
  HomebrewRulings,
} from '../../src/application/campaign/HomebrewRulings';

/** The decisions of one table; `fail` makes the next calls answer an error. */
export function createFakeHomebrew(
  initial: readonly CharacterRuling[] = [],
  given: readonly HomebrewGrant[] = [],
): HomebrewRulings &
  HomebrewGrants & {
    rulings: CharacterRuling[];
    /** What waits for the characters, whoever they are. */
    given: HomebrewGrant[];
    fail(error: SeatError | null): void;
  } {
  const rulings = [...initial];
  const grants = [...given];
  let failure: SeatError | null = null;
  return {
    rulings,
    given: grants,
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
    grant: async (_campaignId, characterId, item) => {
      if (failure) return { ok: false, error: failure };
      grants.push({ id: `grant-${characterId}-${item.id}`, item });
      return { ok: true, value: null };
    },
    waiting: async () =>
      failure ? { ok: false, error: failure } : { ok: true, value: [...grants] },
    close: async (id) => {
      if (failure) return { ok: false, error: failure };
      const at = grants.findIndex((grant) => grant.id === id);
      if (at >= 0) grants.splice(at, 1);
      return { ok: true, value: null };
    },
  };
}
