import type { CampaignSeats, SeatResult } from '../../src/application/campaign/CampaignSeats';
import { fighterCharacter } from '../domain/character/creationFixtures';
import { createFakeAuth } from '../fakes/fakeAuth';
import { createFakeCampaignStore } from '../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../fakes/fakeCharacters';
import { createFakeSeatStore } from '../fakes/fakeSeats';

export const ME = 'user-ana@example.com';
export const BEN = 'ben';
export const CAI = 'cai';

const NAMES = { [ME]: 'Ana', [BEN]: 'Ben', [CAI]: 'Cai' };

export function value<T>(result: SeatResult<T>): T {
  if (!result.ok) throw new Error(`unexpected ${result.error}`);
  return result.value;
}

/** A signed in person (`ME`) and a table with its stores, so a page and a scenario see the same seats. */
export async function seatsWorld() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const campaigns = createFakeCampaignStore();
  const characters = createFakeCharacterStore();
  const store = createFakeSeatStore({ campaigns, characters, names: NAMES });
  let made = 0;

  const props = {
    auth,
    campaigns: campaigns.as(ME),
    characters: characters.as(ME),
    seats: store.as(ME),
  };

  return {
    auth,
    campaigns,
    characters,
    store,
    props,
    /** Page setup whose seats are the given ones. */
    withSeats: (seats: CampaignSeats) => ({ ...props, seats }),
    /** `owner` runs a new table, with the given seats added in order. */
    async table(owner: string, controllers: readonly ('player' | 'ai')[], title = 'La mina') {
      const id = campaigns.seedCampaign(owner, title);
      const seats: string[] = [];
      for (const controller of controllers) {
        seats.push(value(await store.as(owner).addSeat(id, controller)));
      }
      return { id, seats };
    },
    /** `userId` takes the seat through a real invitation. */
    async sit(gm: string, seatId: string, userId: string) {
      const token = value(await store.as(gm).createInvite(seatId));
      value(await store.as(userId).acceptInvite(token));
    },
    async character(owner: string, name: string, profileId = 'srd-5.2') {
      made += 1;
      const id = `d0000000-0000-4000-8000-${String(made).padStart(12, '0')}`;
      const created = await characters.as(owner).create(fighterCharacter({ id, name }), profileId);
      if (!created.ok) throw new Error('no character');
      return id;
    },
  };
}
