import { describe, expect, test } from 'vitest';
import type {
  CompanionDraftRequest,
  CompanionWriter,
} from '../../../../src/application/campaign/companion/CompanionWriter';
import type { WriterError } from '../../../../src/application/campaign/dossier/CampaignWriter';
import { companionFrom, makeCompanion, RAW_ROGUE } from './companionFixtures';

export type CompanionFixture = {
  as(userId: string): CompanionWriter;
  /** A campaign whose gm is `ownerId`. */
  campaign(ownerId: string): string;
  addPlayer(campaignId: string, userId: string): void;
  /** The next draft is the gruff cleric (level 3) or the halfling rogue (level 1). */
  willDraft(who: 'cleric' | 'rogue'): void;
  /** The next draft ends with this error. */
  willFail(
    error: Extract<WriterError, 'out_of_budget' | 'unavailable' | 'timeout' | 'invalid_draft'>,
  ): void;
};

const GM = 'ana';
const PLAYER = 'ben';
const OUTSIDER = 'cai';

const fail = (error: string) => ({ ok: false, error });

/**
 * What every `CompanionWriter` must do. It runs against the in-memory fake and against the Supabase
 * adapter over the whole server stack with a scripted model.
 */
export function describeCompanionWriter(name: string, makeFixture: () => CompanionFixture): void {
  describe(`${name} as a companion writer`, () => {
    function table() {
      const fixture = makeFixture();
      const campaignId = fixture.campaign(GM);
      fixture.addPlayer(campaignId, PLAYER);
      const request = (over: Partial<CompanionDraftRequest> = {}): CompanionDraftRequest => ({
        campaignId,
        concept: 'Una clériga gruñona que odia los barcos.',
        level: 3,
        ...over,
      });
      return { fixture, campaignId, gm: fixture.as(GM), request };
    }

    test('gives the game master the companion that was drafted', async () => {
      const { fixture, gm, request } = table();
      fixture.willDraft('cleric');
      expect(await gm.draft(request())).toStrictEqual({ ok: true, value: makeCompanion() });
    });

    test('drafts each companion at the level asked', async () => {
      const { fixture, gm, request } = table();
      fixture.willDraft('rogue');
      expect(await gm.draft(request({ level: 1 }))).toStrictEqual({
        ok: true,
        value: companionFrom(RAW_ROGUE, 1),
      });
    });

    test('refuses a concept that is blank, and a level that is not one of the sheet', async () => {
      const { gm, request } = table();
      expect(await gm.draft(request({ concept: '   ' }))).toStrictEqual(fail('invalid_request'));
      expect(await gm.draft(request({ level: 0 }))).toStrictEqual(fail('invalid_request'));
      expect(await gm.draft(request({ level: 21 }))).toStrictEqual(fail('invalid_request'));
    });

    test.each([
      ['a player', PLAYER],
      ['somebody outside the campaign', OUTSIDER],
    ])('does not find the campaign for %s', async (_, userId) => {
      const { fixture, request } = table();
      fixture.willDraft('cleric');
      expect(await fixture.as(userId).draft(request())).toStrictEqual(fail('not_found'));
    });

    test.each(['out_of_budget', 'unavailable', 'timeout', 'invalid_draft'] as const)(
      'says %s when the draft ends so',
      async (error) => {
        const { fixture, gm, request } = table();
        fixture.willFail(error);
        expect(await gm.draft(request())).toMatchObject(fail(error));
      },
    );

    test('drafts again after a failure', async () => {
      const { fixture, gm, request } = table();
      fixture.willFail('unavailable');
      fixture.willDraft('cleric');
      await gm.draft(request());
      expect(await gm.draft(request())).toStrictEqual({ ok: true, value: makeCompanion() });
    });

    test('saves a companion for the game master, with the id of its character', async () => {
      const { gm, campaignId } = table();
      const saved = await gm.save(campaignId, makeCompanion());
      expect(saved).toMatchObject({
        ok: true,
        value: { characterId: makeCompanion().character.id },
      });
      expect(saved.ok && saved.value.seatId).toMatch(/\S/);
    });

    test.each([
      ['a player', PLAYER],
      ['somebody outside the campaign', OUTSIDER],
    ])('does not let %s save a companion', async (_, userId) => {
      const { fixture, campaignId } = table();
      expect(await fixture.as(userId).save(campaignId, makeCompanion())).toStrictEqual(
        fail('forbidden'),
      );
    });

    test('keeps at most three companions at a table', async () => {
      const { gm, campaignId } = table();
      for (let count = 0; count < 3; count += 1) {
        expect((await gm.save(campaignId, makeCompanion())).ok).toBe(true);
      }
      expect(await gm.save(campaignId, makeCompanion())).toStrictEqual(fail('too_many'));
    });
  });
}
