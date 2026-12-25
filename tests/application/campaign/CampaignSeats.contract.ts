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
  /** Leaves a character with no hit points, as another campaign would. */
  knockOut(characterId: string): void;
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

      test('a seat shows the display name and the characters of whoever sits, and who is me', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        const own = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(GM).assignCharacter(ids[0] as string, own));
        const cast = [{ id: own, name: 'Aldara', principal: true }];
        const asBen = value(await fixture.as(BEN).list(campaignId))[0];
        const asGm = value(await fixture.as(GM).list(campaignId))[0];
        expect(asBen).toMatchObject({ isMe: true, characters: cast });
        expect(asBen?.displayName).toBeTruthy();
        expect(asGm).toMatchObject({ isMe: false, characters: cast });
        expect(asGm?.userId).toBe(asBen?.userId);
      });

      test('a free seat and an AI seat have no person and no character', async () => {
        const { fixture, campaignId } = await table();
        for (const seat of value(await fixture.as(GM).list(campaignId))) {
          expect(seat).toMatchObject({
            userId: null,
            displayName: null,
            characters: [],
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
        const { fixture, campaignId, ids } = await table(['player']);
        const token = value(await fixture.as(GM).createInvite(ids[0] as string));
        expect(await fixture.as(GM).acceptInvite(token)).toStrictEqual(fail('own_campaign'));
        await sit(fixture, campaignId, ids[0] as string, BEN);
      });

      test('the gm is not told of an invitation that is no longer good', async () => {
        const { fixture, ids } = await table(['player']);
        const old = value(await fixture.as(GM).createInvite(ids[0] as string));
        value(await fixture.as(GM).createInvite(ids[0] as string));
        expect(await fixture.as(GM).acceptInvite(old)).toStrictEqual(fail('invalid_invitation'));
        expect(await fixture.as(GM).acceptInvite('x'.repeat(43))).toStrictEqual(
          fail('invalid_invitation'),
        );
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

    describe('casting the characters of a seat', () => {
      async function seated() {
        const made = await table(['player', 'player', 'ai']);
        await sit(made.fixture, made.campaignId, made.ids[0] as string, BEN);
        await sit(made.fixture, made.campaignId, made.ids[1] as string, CAI);
        return made;
      }

      const listedCast = async (fixture: SeatFixture, campaignId: string, index: number) =>
        value(await fixture.as(GM).list(campaignId))[index]?.characters.map(({ id, principal }) => [
          id,
          principal,
        ]);

      test('the gm casts several characters of the person; the first is the principal', async () => {
        const { fixture, campaignId, ids } = await seated();
        const first = await fixture.character(BEN, 'srd-5.2');
        const second = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(GM).assignCharacter(ids[0] as string, first));
        value(await fixture.as(GM).assignCharacter(ids[0] as string, second));
        value(await fixture.as(GM).assignCharacter(ids[0] as string, second));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([
          [first, true],
          [second, false],
        ]);
      });

      test('the gm names the principal, and the principal is listed first', async () => {
        const { fixture, campaignId, ids } = await seated();
        const first = await fixture.character(BEN, 'srd-5.2');
        const second = await fixture.character(BEN, 'srd-5.2');
        const gm = fixture.as(GM);
        value(await gm.assignCharacter(ids[0] as string, first));
        value(await gm.assignCharacter(ids[0] as string, second));
        value(await gm.setPrincipal(ids[0] as string, second));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([
          [second, true],
          [first, false],
        ]);
        expect(
          await gm.setPrincipal(ids[0] as string, await fixture.character(BEN, 'srd-5.2')),
        ).toStrictEqual(fail('invalid'));
      });

      test('taking the principal out hands it to the one cast longest', async () => {
        const { fixture, campaignId, ids } = await seated();
        const gm = fixture.as(GM);
        const [a, b, c] = [
          await fixture.character(BEN, 'srd-5.2'),
          await fixture.character(BEN, 'srd-5.2'),
          await fixture.character(BEN, 'srd-5.2'),
        ];
        for (const one of [a, b, c]) value(await gm.assignCharacter(ids[0] as string, one));
        value(await gm.unassignCharacter(ids[0] as string, b));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([
          [a, true],
          [c, false],
        ]);
        value(await gm.unassignCharacter(ids[0] as string, a));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([[c, true]]);
        value(await gm.unassignCharacter(ids[0] as string, c));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([]);
      });

      test('the gm casts an AI seat with their own characters', async () => {
        const { fixture, campaignId, ids } = await seated();
        const mine = await fixture.character(GM, 'srd-5.2');
        const bens = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(GM).assignCharacter(ids[2] as string, mine));
        expect(await fixture.as(GM).assignCharacter(ids[2] as string, bens)).toStrictEqual(
          fail('forbidden'),
        );
        expect(await listedCast(fixture, campaignId, 2)).toStrictEqual([[mine, true]]);
      });

      test("only the person's own sheets, of the table's ruleset, and a free seat takes none", async () => {
        const { fixture, ids, campaignId } = await table(['player', 'player', 'player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        await sit(fixture, campaignId, ids[1] as string, CAI);
        const bens = await fixture.character(BEN, 'srd-5.2');
        const gm = fixture.as(GM);
        expect(await gm.assignCharacter(ids[1] as string, bens)).toStrictEqual(fail('forbidden'));
        expect(await gm.assignCharacter(ids[2] as string, bens)).toStrictEqual(fail('forbidden'));
        expect(
          await gm.assignCharacter(ids[0] as string, await fixture.character(BEN, 'other-rules')),
        ).toStrictEqual(fail('invalid'));
        expect(
          await gm.assignCharacter(ids[0] as string, '00000000-0000-4000-8000-000000000000'),
        ).toStrictEqual(fail('forbidden'));
      });

      test('a sheet plays in one seat of the table at most', async () => {
        const { fixture, ids } = await table(['ai', 'ai']);
        const mine = await fixture.character(GM, 'srd-5.2');
        value(await fixture.as(GM).assignCharacter(ids[0] as string, mine));
        expect(await fixture.as(GM).assignCharacter(ids[1] as string, mine)).toStrictEqual(
          fail('invalid'),
        );
      });

      test('only the gm casts: not the person in the seat, not a member, not a stranger', async () => {
        const { fixture, ids } = await seated();
        const bens = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(GM).assignCharacter(ids[0] as string, bens));
        for (const who of [BEN, CAI]) {
          const other = fixture.as(who);
          expect(await other.assignCharacter(ids[0] as string, bens)).toStrictEqual(
            fail('forbidden'),
          );
          expect(await other.unassignCharacter(ids[0] as string, bens)).toStrictEqual(
            fail('forbidden'),
          );
          expect(await other.setPrincipal(ids[0] as string, bens)).toStrictEqual(fail('forbidden'));
        }
        expect(await fixture.as('zoe').assignCharacter(ids[0] as string, bens)).toStrictEqual(
          fail('forbidden'),
        );
      });

      test('the person in a seat picks one of their own sheets as the principal, and changes it whenever they like', async () => {
        const { fixture, campaignId, ids } = await seated();
        const first = await fixture.character(BEN, 'srd-5.2');
        const second = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(BEN).pickCharacter(ids[0] as string, first));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([[first, true]]);
        value(await fixture.as(BEN).pickCharacter(ids[0] as string, second));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([[second, true]]);
        value(await fixture.as(BEN).pickCharacter(ids[0] as string, second));
        value(await fixture.as(GM).assignCharacter(ids[0] as string, first));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([
          [second, true],
          [first, false],
        ]);
        value(await fixture.as(BEN).pickCharacter(ids[0] as string, first));
        expect(await listedCast(fixture, campaignId, 0)).toStrictEqual([[first, true]]);
      });

      test("nobody picks for another person's seat, with another person's sheet, or one of another ruleset", async () => {
        const { fixture, ids } = await seated();
        const bens = await fixture.character(BEN, 'srd-5.2');
        const cais = await fixture.character(CAI, 'srd-5.2');
        const ben = fixture.as(BEN);
        expect(await ben.pickCharacter(ids[1] as string, bens)).toStrictEqual(fail('forbidden'));
        expect(await ben.pickCharacter(ids[0] as string, cais)).toStrictEqual(fail('forbidden'));
        expect(await ben.pickCharacter(ids[2] as string, bens)).toStrictEqual(fail('forbidden'));
        expect(await fixture.as(GM).pickCharacter(ids[0] as string, bens)).toStrictEqual(
          fail('forbidden'),
        );
        expect(await fixture.as('zoe').pickCharacter(ids[0] as string, bens)).toStrictEqual(
          fail('forbidden'),
        );
        expect(
          await ben.pickCharacter(ids[0] as string, await fixture.character(BEN, 'other-rules')),
        ).toStrictEqual(fail('invalid'));
        expect(
          await ben.pickCharacter(ids[0] as string, '00000000-0000-4000-8000-000000000000'),
        ).toStrictEqual(fail('forbidden'));
      });

      test('the gm lists what each seat may be cast with, and nobody else does', async () => {
        const { fixture, campaignId, ids } = await seated();
        const bens = await fixture.character(BEN, 'srd-5.2');
        const mine = await fixture.character(GM, 'srd-5.2');
        await fixture.character(BEN, 'other-rules');
        await fixture.character(CAI, 'srd-5.2');
        const castable = value(await fixture.as(GM).listCastable(campaignId));
        expect(castable.filter(({ seatId }) => seatId === ids[0])).toStrictEqual([
          { seatId: ids[0], characterId: bens, name: 'Aldara' },
        ]);
        expect(castable.filter(({ seatId }) => seatId === ids[2])).toStrictEqual([
          { seatId: ids[2], characterId: mine, name: 'Aldara' },
        ]);
        expect(castable).toHaveLength(3);
        expect(await fixture.as(BEN).listCastable(campaignId)).toStrictEqual(fail('forbidden'));
        expect(await fixture.as('zoe').listCastable(campaignId)).toStrictEqual(fail('forbidden'));
      });
    });

    describe('a character that comes with no hit points', () => {
      async function arrival() {
        const { fixture, campaignId, ids, gm } = await table(['player', 'player']);
        const [seat, other] = ids as [string, string];
        await sit(fixture, campaignId, seat, BEN);
        await sit(fixture, campaignId, other, CAI);
        const own = await fixture.character(BEN, 'srd-5.2');
        fixture.knockOut(own);
        value(await gm.assignCharacter(seat, own));
        const castSeenBy = async (who: string) =>
          value(await fixture.as(who).list(campaignId))[0]?.characters;
        return { fixture, gm, seat, other, own, castSeenBy };
      }

      test('is told to the gm and to nobody else, and healing it ends that', async () => {
        const { gm, seat, own, castSeenBy } = await arrival();
        const plain = { id: own, name: 'Aldara', principal: true };
        expect(await castSeenBy(GM)).toStrictEqual([{ ...plain, fallen: true }]);
        expect(await castSeenBy(BEN)).toStrictEqual([plain]);
        expect(await gm.healArrival(seat, own, 12)).toStrictEqual({ ok: true, value: null });
        expect(await castSeenBy(GM)).toStrictEqual([plain]);
        expect(await gm.healArrival(seat, own, 12)).toStrictEqual(fail('invalid'));
      });

      test('is healed by the gm alone, in its own seat and with some hit points', async () => {
        const { fixture, gm, seat, other, own, castSeenBy } = await arrival();
        for (const who of [BEN, CAI, 'dan']) {
          expect(await fixture.as(who).healArrival(seat, own, 12)).toStrictEqual(fail('forbidden'));
        }
        expect(await gm.healArrival(other, own, 12)).toStrictEqual(fail('invalid'));
        expect(await gm.healArrival(seat, own, 0)).toStrictEqual(fail('invalid'));
        expect((await castSeenBy(GM))?.[0]?.fallen).toBe(true);
      });
    });

    describe('the gm sits at their own table', () => {
      test('takes a free person seat, keeps the table, and offers their own sheets', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'player']);
        const mine = await fixture.character(GM, 'srd-5.2');
        await fixture.character(GM, 'other-rules');
        expect(value(await fixture.as(GM).listCastable(campaignId))).toStrictEqual([]);
        value(await fixture.as(GM).takeSeat(ids[0] as string));
        expect(fixture.roleOf(campaignId, GM)).toBe('gm');
        expect(value(await fixture.as(GM).list(campaignId))[0]).toMatchObject({
          userId: GM,
          isMe: true,
        });
        expect(value(await fixture.as(GM).listCastable(campaignId))).toMatchObject([
          { seatId: ids[0], characterId: mine },
        ]);
        value(await fixture.as(GM).assignCharacter(ids[0] as string, mine));
      });

      test('takes the seat of an open invitation, which then no longer works', async () => {
        const { fixture, ids } = await table(['player']);
        const token = value(await fixture.as(GM).createInvite(ids[0] as string));
        value(await fixture.as(GM).takeSeat(ids[0] as string));
        expect(await fixture.as(BEN).acceptInvite(token)).toStrictEqual(fail('invalid_invitation'));
      });

      test('holds one person seat only', async () => {
        const { fixture, ids } = await table(['player', 'player']);
        value(await fixture.as(GM).takeSeat(ids[0] as string));
        expect(await fixture.as(GM).takeSeat(ids[1] as string)).toStrictEqual(fail('invalid'));
        expect(await fixture.as(GM).takeSeat(ids[0] as string)).toStrictEqual(fail('invalid'));
      });

      test('does not take an AI seat or one somebody holds', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'ai']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(await fixture.as(GM).takeSeat(ids[0] as string)).toStrictEqual(fail('invalid'));
        expect(await fixture.as(GM).takeSeat(ids[1] as string)).toStrictEqual(fail('invalid'));
      });

      test('is for the gm of that table alone', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        expect(await fixture.as(BEN).takeSeat(ids[1] as string)).toStrictEqual(fail('forbidden'));
        expect(await fixture.as(CAI).takeSeat(ids[1] as string)).toStrictEqual(fail('forbidden'));
        expect(await fixture.as(GM).takeSeat('5ea70000-0000-4000-8000-ffffffffffff')).toStrictEqual(
          fail('forbidden'),
        );
      });

      test('leaving frees the seat and its cast and the gm still runs the table', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        value(await fixture.as(GM).takeSeat(ids[0] as string));
        value(
          await fixture
            .as(GM)
            .assignCharacter(ids[0] as string, await fixture.character(GM, 'srd-5.2')),
        );
        value(await fixture.as(GM).leaveSeat(ids[0] as string));
        expect(fixture.roleOf(campaignId, GM)).toBe('gm');
        expect(value(await fixture.as(GM).list(campaignId))[0]).toMatchObject({
          userId: null,
          characters: [],
        });
        value(await fixture.as(GM).takeSeat(ids[0] as string));
      });
    });

    describe('leaving and emptying', () => {
      test('leaving frees the seat and its cast and ends the access', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        value(
          await fixture
            .as(GM)
            .assignCharacter(ids[0] as string, await fixture.character(BEN, 'srd-5.2')),
        );
        value(await fixture.as(BEN).leaveSeat(ids[0] as string));
        expect(fixture.roleOf(campaignId, BEN)).toBeUndefined();
        expect(await fixture.as(BEN).list(campaignId)).toStrictEqual(fail('forbidden'));
        expect(value(await fixture.as(GM).list(campaignId))[0]).toMatchObject({
          userId: null,
          characters: [],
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

      test('emptying a seat clears its cast, and the sheet stays its own', async () => {
        const { fixture, campaignId, ids } = await table(['player']);
        await sit(fixture, campaignId, ids[0] as string, BEN);
        const own = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(GM).assignCharacter(ids[0] as string, own));
        value(await fixture.as(GM).releaseSeat(ids[0] as string));
        await sit(fixture, campaignId, ids[0] as string, CAI);
        expect(value(await fixture.as(GM).list(campaignId))[0]?.characters).toStrictEqual([]);
        expect(await fixture.as(GM).assignCharacter(ids[0] as string, own)).toStrictEqual(
          fail('forbidden'),
        );
      });

      test('an AI seat cannot be emptied', async () => {
        const { gm, ids } = await table(['ai']);
        expect(await gm.releaseSeat(ids[0] as string)).toStrictEqual(fail('invalid'));
      });
    });

    describe('the export', () => {
      test('lists only the seats the person sits in, with the characters cast in them', async () => {
        const { fixture, campaignId, ids } = await table(['player', 'ai', 'player']);
        await sit(fixture, campaignId, ids[2] as string, BEN);
        const own = await fixture.character(BEN, 'srd-5.2');
        const spare = await fixture.character(BEN, 'srd-5.2');
        value(await fixture.as(GM).assignCharacter(ids[2] as string, own));
        value(await fixture.as(GM).assignCharacter(ids[2] as string, spare));
        expect(value(await fixture.as(BEN).exportMine())).toStrictEqual([
          {
            campaignId,
            controller: 'player',
            position: 3,
            characters: [
              { id: own, principal: true },
              { id: spare, principal: false },
            ],
          },
        ]);
        expect(value(await fixture.as(GM).exportMine())).toStrictEqual([]);
        expect(value(await fixture.as(CAI).exportMine())).toStrictEqual([]);
      });
    });
  });
}
