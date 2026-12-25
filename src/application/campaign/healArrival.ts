import { deriveStats } from '../../domain/character/deriveStats';
import type { RuleProfile } from '../../domain/rules/RuleProfile';
import type { CharacterRepository } from '../character/CharacterRepository';
import type { ProfileSource } from '../character/wizard/ProfileSource';
import type { CampaignSeats, SeatResult } from './CampaignSeats';

export type HealArrivalDeps = {
  characters: Pick<CharacterRepository, 'getInParty'>;
  profiles: ProfileSource;
  seats: Pick<CampaignSeats, 'healArrival'>;
};

/** Gives all its hit points back to a character that came to the table with none left. */
export async function healArrival(
  { characters, profiles, seats }: HealArrivalDeps,
  seatId: string,
  characterId: string,
): Promise<SeatResult<null>> {
  const read = await characters.getInParty(characterId);
  if (!read.ok) return { ok: false, error: read.error === 'network' ? 'network' : 'unknown' };
  if (read.value === null) return { ok: false, error: 'forbidden' };
  let profile: RuleProfile;
  try {
    profile = await profiles.load();
  } catch {
    return { ok: false, error: 'network' };
  }
  const { maxHitPoints } = deriveStats(read.value.character, profile);
  return seats.healArrival(seatId, characterId, maxHitPoints);
}
