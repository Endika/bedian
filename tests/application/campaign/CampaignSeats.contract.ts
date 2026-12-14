import { describe, expect, test } from 'vitest';
import type { CampaignRole } from '../../../src/application/campaign/CampaignAccess';
import {
  type CampaignSeats,
  INVITE_DAYS,
  SEAT_LIMIT,
  type SeatResult,
} from '../../../src/application/campaign/CampaignSeats';

export type SeatFixture = {
  as(userId: string): CampaignSeats;
  /** A campaign whose gm is `ownerId`. */
  campaign(ownerId: string): string;
  /** A character of `ownerId` under the given ruleset. */
  character(ownerId: string, profileId: string): Promise<string>;
  roleOf(campaignId: string, userId: string): CampaignRole | undefined;
  advance(milliseconds: number): void;
};

const GM = 'ana';
const BEN = 'ben';
const CAI = 'cai';
const DAY = 24 * 60 * 60 * 1000;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const fail = (error: string) => ({ ok: false, error });

function value<T>(result: SeatResult<T>): T {
  if (!result.ok) throw new Error(`unexpected ${result.error}`);
  return result.value;
}

/**
 * What every `CampaignSeats` must do. It runs against the in-memory fake and against the Supabase
 * adapter over a fake client; with a local Supabase, build a fixture that signs in one client per
 * user id and pass it here.
 */
export function describeCampaignSeats(name: string, makeFixture: () => SeatFixture): void {
  describe(`${name} as campaign seats`, () => {
    async function table(controllers: readonly ('player' | 'ai')[] = ['player', 'ai']) {
      const fixture = makeFixture();
      const campaignId = fixture.campaign(GM);
      const ids: string[] = [];
      for (const controller of controllers) {
        ids.push(value(await fixture.as(GM).addSeat(campaignId, controller)));
      }
      return { fixture, campaignId, ids, gm: fixture.as(GM) };
    }

    async function sit(
      fixture: SeatFixture,
      campaignId: string,
      seatId: string,
      userId: string,
    ): Promise<void> {
      const token = value(await fixture.as(GM).createInvite(seatId));
      expect(value(await fixture.as(userId).acceptInvite(token))).toBe(campaignId);
    }

    describe('adding and listing', () => {
      test('the gm adds seats and every member lists them in order', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'ai', 'player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        for (const who of [GM, BEN]) {
          const listed = value(await fixture.as(who).list(campaignId));
          expect(
            listed.map((seat) => [seat.position, seat.controller, seat.userId !== null]),
          ).toStrictEqual([
            [1, 'player', true],
            [2, 'ai', false],
            [3, 'player', false],
          ]);
          expect(listed.map((seat) => seat.id)).toStrictEqual(ids);
        }
      });

      test('a seat shows the display name and the character of whoever sits, and who is me', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        const own = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(BEN).setSeatCharacter(ids[0] as string, own));
        const asBen = value(await fixture.as(BEN).list(campaignId))[0];
        const asGm = value(await fixture.as(GM).list(campaignId))[0];
        expect(asBen).toMatchObject({ isMe: true, characterId: own, characterName: 'Aldara' });
        expect(asBen?.displayName).toBeTruthy();
        expect(asGm).toMatchObject({ isMe: false, characterId: own, characterName: 'Aldara' });
        expect(asGm?.userId).toBe(asBen?.userId);
      });

      test('a free seat and an AI seat have no person and no character', async () => {
        const { fixture, campaignId } = await table();
        for (const seat of value(await fixture.as(GM).list(campaignId))) {
          expect(seat).toMatchObject({
            userId: null,
            displayName: null,
            characterId: null,
            characterName: null,
            isMe: false,
          });
        }
      });

      test('someone who is not at the table can neither list nor add', async () => {
        const { fixture, campaignId } = await table();
        expect(await fixture.as(CAI).list(campaignId)).toStrictEqual(fail('forbidden'));
        expect(await fixture.as(CAI).addSeat(campaignId, 'player')).toStrictEqual(
          fail('forbidden'),
        );
      });

      test('a player cannot add seats', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(await fixture.as(BEN).addSeat(campaignId, 'player')).toStrictEqual(
          fail('forbidden'),
        );
      });

      test('a controller other than player or ai is invalid', async () => {
        const { gm, campaignId } = await table([]);
        expect(await gm.addSeat(campaignId, 'wizard' as never)).toStrictEqual(fail('invalid'));
      });

      test('there are at most eight seats and a removed one frees a place', async () => {
        const { gm, campaignId, ids } = await table(Array(SEAT_LIMIT).fill('player'));
        expect(ids).toHaveLength(8);
        expect(await gm.addSeat(campaignId, 'player')).toStrictEqual(fail('too_many'));
        expect(await gm.addSeat(campaignId, 'ai')).toStrictEqual(fail('too_many'));
        value(await gm.removeSeat(ids[3] as string));
        value(await gm.addSeat(campaignId, 'ai'));
        const positions = value(await gm.list(campaignId)).map((seat) => seat.position);
        expect(positions).toStrictEqual([1, 2, 3, 5, 6, 7, 8, 9]);
      });
    });

    describe('removing', () => {
      test('only the gm removes a seat', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(await fixture.as(BEN).removeSeat(ids[1] as string)).toStrictEqual(fail('forbidden'));
        expect(await fixture.as(CAI).removeSeat(ids[1] as string)).toStrictEqual(fail('forbidden'));
        expect(value(await fixture.as(GM).list(campaignId))).toHaveLength(2);
      });

      test('a seat that does not exist is refused like one that is not yours', async () => {
        const { gm } = await table([]);
        expect(await gm.removeSeat('00000000-0000-4000-8000-000000000000')).toStrictEqual(
          fail('forbidden'),
        );
      });

      test('removing an occupied seat takes the person out of the table', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(fixture.roleOf(campaignId, BEN)).toBe('player');
        value(await fixture.as(GM).removeSeat(ids[0] as string));
        expect(fixture.roleOf(campaignId, BEN)).toBeUndefined();
        expect(await fixture.as(BEN).list(campaignId)).toStrictEqual(fail('forbidden'));
      });
    });

    describe('inviting', () => {
      test('the gm gets a token of 43 characters of base64url, a different one each time', async () => {
        const { gm, ids } = await table(['player']);
        const first = value(await gm.createInvite(ids[0] as string));
        const second = value(await gm.createInvite(ids[0] as string));
        expect(first).toMatch(TOKEN);
        expect(second).toMatch(TOKEN);
        expect(second).not.toBe(first);
      });

      test('only the gm invites', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(await fixture.as(BEN).createInvite(ids[1] as string)).toStrictEqual(
          fail('forbidden'),
        );
        expect(await fixture.as(CAI).createInvite(ids[1] as string)).toStrictEqual(
          fail('forbidden'),
        );
      });

      test('an AI seat and a taken seat take no invitation', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'ai']);
        expect(await fixture.as(GM).createInvite(ids[1] as string)).toStrictEqual(fail('invalid'));
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(await fixture.as(GM).createInvite(ids[0] as string)).toStrictEqual(fail('invalid'));
      });

      test('a new invitation cancels the earlier open one of the seat', async () => {
        const { fixture, ids } = await table(['player']);
        const old = value(await fixture.as(GM).createInvite(ids[0] as string));
        const current = value(await fixture.as(GM).createInvite(ids[0] as string));
        expect(await fixture.as(BEN).acceptInvite(old)).toStrictEqual(fail('invalid_invitation'));
        expect(await fixture.as(BEN).acceptInvite(current)).toHaveProperty('ok', true);
      });
    });

    describe('accepting', () => {
      test('seats the person, makes them a player and gives the campaign', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        expect(fixture.roleOf(campaignId, BEN)).toBeUndefined();
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(fixture.roleOf(campaignId, BEN)).toBe('player');
        expect(value(await fixture.as(BEN).list(campaignId))[0]).toMatchObject({ isMe: true });
      });

      test('works once', async () => {
        const { fixture, ids } = await table(['player', 'player']);
        const token = value(await fixture.as(GM).createInvite(ids[0] as string));
        expect(await fixture.as(BEN).acceptInvite(token)).toHaveProperty('ok', true);
        expect(await fixture.as(CAI).acceptInvite(token)).toStrictEqual(fail('invalid_invitation'));
      });

      test('works for seven days and not a moment more', async () => {
        const { fixture, ids } = await table(['player', 'player']);
        const early = value(await fixture.as(GM).createInvite(ids[0] as string));
        const late = value(await fixture.as(GM).createInvite(ids[1] as string));
        fixture.advance(INVITE_DAYS * DAY - 1);
        expect(await fixture.as(BEN).acceptInvite(early)).toHaveProperty('ok', true);
        fixture.advance(1);
        expect(await fixture.as(CAI).acceptInvite(late)).toStrictEqual(fail('invalid_invitation'));
      });

      test('an unknown token and an empty one are refused the same way', async () => {
        const { fixture } = await table(['player']);
        expect(await fixture.as(BEN).acceptInvite('x'.repeat(43))).toStrictEqual(
          fail('invalid_invitation'),
        );
        expect(await fixture.as(BEN).acceptInvite('')).toStrictEqual(fail('invalid_invitation'));
      });

      test('the gm cannot take a seat at their own table', async () => {
        const { fixture, ids } = await table(['player']);
        const token = value(await fixture.as(GM).createInvite(ids[0] as string));
        expect(await fixture.as(GM).acceptInvite(token)).toStrictEqual(fail('invalid_invitation'));
      });

      test('nobody takes a second seat at the same table', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        const token = value(await fixture.as(GM).createInvite(ids[1] as string));
        expect(await fixture.as(BEN).acceptInvite(token)).toStrictEqual(fail('invalid_invitation'));
      });

      test('an invitation to a seat that was removed is refused', async () => {
        const { fixture, ids } = await table(['player']);
        const token = value(await fixture.as(GM).createInvite(ids[0] as string));
        value(await fixture.as(GM).removeSeat(ids[0] as string));
        expect(await fixture.as(BEN).acceptInvite(token)).toStrictEqual(fail('invalid_invitation'));
      });
    });

    describe('the character of a seat', () => {
      test('the person picks one of theirs and can clear it', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        const own = await fixture.character(BEN, 'srd-5.2');
        const ben = fixture.as(BEN);
        value(await ben.setSeatCharacter(ids[0] as string, own));
        expect(value(await ben.list(campaignId))[0]?.characterId).toBe(own);
        value(await ben.setSeatCharacter(ids[0] as string, null));
        expect(value(await ben.list(campaignId))[0]).toMatchObject({
          characterId: null,
          characterName: null,
        });
      });

      test("another person's character is refused, and so is a seat that is not yours", async () => {
        const { fixture, campaignId, ids } = await table(['player', 'player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        await sit(fixture, campaignId, ids[1] as string, CAI);
        const bens = await fixture.character(BEN, 'srd-5.2');
        expect(await fixture.as(CAI).setSeatCharacter(ids[1] as string, bens)).toStrictEqual(
          fail('forbidden'),
        );
        expect(await fixture.as(CAI).setSeatCharacter(ids[0] as string, null)).toStrictEqual(
          fail('forbidden'),
        );
        expect(await fixture.as(GM).setSeatCharacter(ids[0] as string, null)).toStrictEqual(
          fail('forbidden'),
        );
      });

      test('a character of another ruleset is invalid', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        const other = await fixture.character(BEN, 'other-rules');
        expect(await fixture.as(BEN).setSeatCharacter(ids[0] as string, other)).toStrictEqual(
          fail('invalid'),
        );
      });
    });

    describe('leaving and emptying', () => {
      test('leaving frees the seat and its character and ends the access', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        value(
          await fixture
            .as(BEN)
            .setSeatCharacter(ids[0] as string, await fixture.character(BEN, 'srd-5.2')),
        );
        value(await fixture.as(BEN).leaveSeat(ids[0] as string));
        expect(fixture.roleOf(campaignId, BEN)).toBeUndefined();
        expect(await fixture.as(BEN).list(campaignId)).toStrictEqual(fail('forbidden'));
        expect(value(await fixture.as(GM).list(campaignId))[0]).toMatchObject({
          userId: null,
          characterId: null,
        });
      });

      test('only the person in a seat leaves it', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(await fixture.as(CAI).leaveSeat(ids[0] as string)).toStrictEqual(fail('forbidden'));
        expect(await fixture.as(GM).leaveSeat(ids[0] as string)).toStrictEqual(fail('forbidden'));
      });

      test('the gm empties a seat, which can be invited again; nobody else can', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(await fixture.as(BEN).releaseSeat(ids[0] as string)).toStrictEqual(
          fail('forbidden'),
        );
        value(await fixture.as(GM).releaseSeat(ids[0] as string));
        expect(fixture.roleOf(campaignId, BEN)).toBeUndefined();
        await sit(fixture, campaignId, ids[0] as string, CAI);
        expect(fixture.roleOf(campaignId, CAI)).toBe('player');
      });

      test('emptying a seat cancels its open invitation', async () => {
        const { fixture, ids } = await table(['player']);
        const token = value(await fixture.as(GM).createInvite(ids[0] as string));
        value(await fixture.as(GM).releaseSeat(ids[0] as string));
        expect(await fixture.as(BEN).acceptInvite(token)).toStrictEqual(fail('invalid_invitation'));
      });

      test('an AI seat cannot be emptied', async () => {
        const { gm, ids } = await table(['ai']);
        expect(await gm.releaseSeat(ids[0] as string)).toStrictEqual(fail('invalid'));
      });
    });

    describe('the export', () => {
      test('lists only the seats the person sits in', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'ai', 'player']);
        await sit(fixture, campaignId, ids[2] as string, BEN);
        const own = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(BEN).setSeatCharacter(ids[2] as string, own));
        expect(value(await fixture.as(BEN).exportMine())).toStrictEqual([
          { campaignId, controller: 'player', position: 3, characterId: own },
        ]);
        expect(value(await fixture.as(GM).exportMine())).toStrictEqual([]);
        expect(value(await fixture.as(CAI).exportMine())).toStrictEqual([]);
      });
    });
  });
}
