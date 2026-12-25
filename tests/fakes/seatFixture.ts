import { createSupabaseSeats } from '../../src/infrastructure/supabase/supabaseSeats';
import type { SeatFixture } from '../application/campaign/CampaignSeats.contract';
import { fighterCharacter } from '../domain/character/creationFixtures';
import { createFakeCampaignStore, type FakeCampaignStore } from './fakeCampaigns';
import { createFakeCharacterStore, type FakeCharacterStore } from './fakeCharacters';
import { createFakeSeatStore, type FakeSeatStore } from './fakeSeats';
import { seatsApiOverStore } from './seatsApiOverStore';

const START = Date.parse('2026-12-14T10:00:00.000Z');

export function makeSeatFixture(wrap?: 'adapter'): SeatFixture & {
  campaigns: FakeCampaignStore;
  characters: FakeCharacterStore;
  seats: FakeSeatStore;
} {
  const campaigns = createFakeCampaignStore();
  const characters = createFakeCharacterStore();
  const seats = createFakeSeatStore({ campaigns, characters, now: () => START });
  let made = 0;
  return {
    campaigns,
    characters,
    seats,
    as: (userId) =>
      wrap === 'adapter' ? createSupabaseSeats(seatsApiOverStore(seats, userId)) : seats.as(userId),
    campaign: (ownerId) => campaigns.seedCampaign(ownerId, 'La mina'),
    async character(ownerId, profileId) {
      made += 1;
      const id = `c0000000-0000-4000-8000-${String(made).padStart(12, '0')}`;
      const created = await characters
        .as(ownerId)
        .create(fighterCharacter({ id, name: 'Aldara' }), profileId);
      if (!created.ok) throw new Error('no character');
      return id;
    },
    knockOut: (characterId) => characters.setHitPoints(characterId, 0),
    roleOf: (campaignId, userId) => campaigns.roleOf(campaignId, userId),
    advance: (milliseconds) => seats.advance(milliseconds),
  };
}
