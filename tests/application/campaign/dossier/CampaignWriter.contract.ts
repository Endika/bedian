import { describe, expect, test } from 'vitest';
import type {
  CampaignWriter,
  DraftRequest,
  WriterError,
} from '../../../../src/application/campaign/dossier/CampaignWriter';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { draft } from '../../ai/dossierFixtures';

export type WriterFixture = {
  as(userId: string): CampaignWriter;
  /** A campaign whose gm is `ownerId`. */
  campaign(ownerId: string): string;
  addPlayer(campaignId: string, userId: string): void;
  /** The next drafts, one for each request. */
  willDraft(...dossiers: Dossier[]): void;
  /** The next draft ends with this error. */
  willFail(
    error: Extract<WriterError, 'out_of_budget' | 'unavailable' | 'timeout' | 'invalid_draft'>,
  ): void;
};

const GM = 'ana';
const PLAYER = 'ben';
const OUTSIDER = 'cai';

const fail = (error: WriterError) => ({
  ok: false,
  error,
  ...(error === 'out_of_budget' ? { scope: 'daily' } : {}),
});

/**
 * What every `CampaignWriter` must do. It runs against the in-memory fake and against the Supabase
 * adapter over the whole server stack with a scripted model; with a local bridge, build a fixture
 * that signs in one client per user id and pass it here.
 */
export function describeCampaignWriter(name: string, makeFixture: () => WriterFixture): void {
  describe(`${name} as a campaign writer`, () => {
    function table() {
      const fixture = makeFixture();
      const campaignId = fixture.campaign(GM);
      fixture.addPlayer(campaignId, PLAYER);
      const request = (over: Partial<DraftRequest> = {}): DraftRequest => ({
        campaignId,
        request: 'Una aventura corta de 2 horas en un pantano.',
        players: { count: 2, levels: [1, 2] },
        ...over,
      });
      return { fixture, gm: fixture.as(GM), request };
    }

    test('gives the game master the dossier that was drafted', async () => {
      const { fixture, gm, request } = table();
      fixture.willDraft(draft());
      expect(await gm.draft(request())).toStrictEqual({ ok: true, value: draft() });
    });

    test('drafts one dossier for each request', async () => {
      const { fixture, gm, request } = table();
      fixture.willDraft(draft({ title: 'Primero' }), draft({ title: 'Segundo' }));
      expect(await gm.draft(request())).toMatchObject({ ok: true, value: { title: 'Primero' } });
      expect(await gm.draft(request())).toMatchObject({ ok: true, value: { title: 'Segundo' } });
    });

    test('refuses a request that is blank', async () => {
      const { gm, request } = table();
      expect(await gm.draft(request({ request: '   ' }))).toStrictEqual(fail('invalid_request'));
    });

    test.each([
      ['a player', PLAYER],
      ['somebody outside the campaign', OUTSIDER],
    ])('does not find the campaign for %s', async (_, userId) => {
      const { fixture, request } = table();
      fixture.willDraft(draft());
      expect(await fixture.as(userId).draft(request())).toStrictEqual(fail('not_found'));
    });

    test.each(['out_of_budget', 'unavailable', 'timeout', 'invalid_draft'] as const)(
      'says %s when the draft ends so',
      async (error) => {
        const { fixture, gm, request } = table();
        fixture.willFail(error);
        expect(await gm.draft(request())).toStrictEqual(fail(error));
      },
    );

    test('drafts again after a failure', async () => {
      const { fixture, gm, request } = table();
      fixture.willFail('unavailable');
      fixture.willDraft(draft());
      await gm.draft(request());
      expect(await gm.draft(request())).toStrictEqual({ ok: true, value: draft() });
    });
  });
}
