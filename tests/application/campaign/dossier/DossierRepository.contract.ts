import { describe, expect, test } from 'vitest';
import {
  type DossierRepository,
  type DossierResult,
  NO_DOSSIER_VERSION,
} from '../../../../src/application/campaign/dossier/DossierRepository';
import { makeDossier, makeLinkedDossier } from '../../../domain/campaign/dossier/dossierFixtures';

export type DossierFixture = {
  as(userId: string): DossierRepository;
  /** A campaign whose gm is `ownerId`. */
  campaign(ownerId: string): string;
  addPlayer(campaignId: string, userId: string): void;
};

const GM = 'ana';
const PLAYER = 'ben';
const OUTSIDER = 'cai';

const fail = (error: string) => ({ ok: false, error });

function value<T>(result: DossierResult<T>): T {
  if (!result.ok) throw new Error(`unexpected ${result.error}`);
  return result.value;
}

/**
 * What every `DossierRepository` must do. It runs against the in-memory fake and against the
 * Supabase adapter over a fake client; with a local Supabase, build a fixture that signs in one
 * client per user id and pass it here.
 */
export function describeDossierRepository(name: string, makeFixture: () => DossierFixture): void {
  describe(`${name} as a dossier repository`, () => {
    function table() {
      const fixture = makeFixture();
      const campaignId = fixture.campaign(GM);
      fixture.addPlayer(campaignId, PLAYER);
      return { fixture, campaignId, gm: fixture.as(GM) };
    }

    test('a campaign has no dossier until its gm saves one', async () => {
      const { campaignId, gm } = table();
      expect(value(await gm.load(campaignId))).toBeNull();
    });

    test('the first save needs no version and the dossier comes back as it was saved', async () => {
      const { campaignId, gm } = table();
      expect(NO_DOSSIER_VERSION).toBe(0);
      expect(value(await gm.save(campaignId, makeDossier(), NO_DOSSIER_VERSION))).toBe(1);
      expect(value(await gm.load(campaignId))).toStrictEqual({
        dossier: makeDossier(),
        version: 1,
      });
    });

    test('the links of the dossier come back as they were saved', async () => {
      const { campaignId, gm } = table();
      await gm.save(campaignId, makeLinkedDossier(), NO_DOSSIER_VERSION);
      expect(value(await gm.load(campaignId))).toStrictEqual({
        dossier: makeLinkedDossier(),
        version: 1,
      });
    });

    test('saving the version read gives the next one and replaces the dossier', async () => {
      const { campaignId, gm } = table();
      await gm.save(campaignId, makeDossier(), 0);
      const changed = makeDossier({ title: 'La mina hundida', scenes: [] });
      expect(value(await gm.save(campaignId, changed, 1))).toBe(2);
      expect(value(await gm.load(campaignId))).toStrictEqual({ dossier: changed, version: 2 });
    });

    test('an old version is a conflict and nothing is written', async () => {
      const { campaignId, gm } = table();
      await gm.save(campaignId, makeDossier(), 0);
      await gm.save(campaignId, makeDossier({ title: 'Segunda' }), 1);
      expect(await gm.save(campaignId, makeDossier({ title: 'Vieja' }), 1)).toStrictEqual(
        fail('conflict'),
      );
      expect(await gm.save(campaignId, makeDossier({ title: 'Futura' }), 5)).toStrictEqual(
        fail('conflict'),
      );
      expect(value(await gm.load(campaignId))?.dossier?.title).toBe('Segunda');
    });

    test('a first save over a dossier that exists is a conflict', async () => {
      const { campaignId, gm } = table();
      await gm.save(campaignId, makeDossier(), 0);
      expect(await gm.save(campaignId, makeDossier({ title: 'Otra' }), 0)).toStrictEqual(
        fail('conflict'),
      );
      expect(value(await gm.load(campaignId))?.version).toBe(1);
    });

    test('a version with no dossier behind it is a conflict', async () => {
      const { campaignId, gm } = table();
      expect(await gm.save(campaignId, makeDossier(), 3)).toStrictEqual(fail('conflict'));
      expect(value(await gm.load(campaignId))).toBeNull();
    });

    test('a player sees nothing and cannot save', async () => {
      const { fixture, campaignId, gm } = table();
      await gm.save(campaignId, makeDossier(), 0);
      const player = fixture.as(PLAYER);
      expect(value(await player.load(campaignId))).toBeNull();
      expect(await player.save(campaignId, makeDossier({ title: 'Mío' }), 1)).toStrictEqual(
        fail('forbidden'),
      );
      expect(await player.save(campaignId, makeDossier({ title: 'Mío' }), 0)).toStrictEqual(
        fail('forbidden'),
      );
      expect(value(await gm.load(campaignId))).toStrictEqual({
        dossier: makeDossier(),
        version: 1,
      });
    });

    test('someone from outside sees nothing and cannot save', async () => {
      const { fixture, campaignId, gm } = table();
      await gm.save(campaignId, makeDossier(), 0);
      const outsider = fixture.as(OUTSIDER);
      expect(value(await outsider.load(campaignId))).toBeNull();
      expect(await outsider.save(campaignId, makeDossier(), 1)).toStrictEqual(fail('forbidden'));
    });

    test('a gm of another campaign cannot touch this one', async () => {
      const { fixture, campaignId, gm } = table();
      await gm.save(campaignId, makeDossier(), 0);
      const other = fixture.campaign(OUTSIDER);
      expect(await fixture.as(OUTSIDER).save(campaignId, makeDossier(), 1)).toStrictEqual(
        fail('forbidden'),
      );
      expect(value(await fixture.as(OUTSIDER).save(other, makeDossier({ title: 'Otra' }), 0))).toBe(
        1,
      );
      expect(value(await gm.load(campaignId))?.dossier?.title).toBe('La mina perdida');
      expect(value(await gm.load(other))).toBeNull();
    });

    test('a dossier past the size the table allows is invalid', async () => {
      const { campaignId, gm } = table();
      expect(
        await gm.save(campaignId, makeDossier({ premise: 'x'.repeat(200_000) }), 0),
      ).toStrictEqual(fail('invalid'));
      expect(value(await gm.load(campaignId))).toBeNull();
    });

    test('the scene the group is in is none until the gm says, and the gm may change it or clear it', async () => {
      const { campaignId, gm } = table();
      expect(value(await gm.currentScene(campaignId))).toBeNull();
      expect(value(await gm.setCurrentScene(campaignId, 'scene-1'))).toBeNull();
      expect(value(await gm.currentScene(campaignId))).toBe('scene-1');
      await gm.setCurrentScene(campaignId, 'scene-2');
      expect(value(await gm.currentScene(campaignId))).toBe('scene-2');
      await gm.setCurrentScene(campaignId, null);
      expect(value(await gm.currentScene(campaignId))).toBeNull();
    });

    test('a player reads the scene but cannot change it, and someone from outside reads none', async () => {
      const { fixture, campaignId, gm } = table();
      await gm.setCurrentScene(campaignId, 'scene-1');
      const player = fixture.as(PLAYER);
      expect(value(await player.currentScene(campaignId))).toBe('scene-1');
      expect(await player.setCurrentScene(campaignId, 'scene-2')).toStrictEqual(fail('forbidden'));
      expect(await fixture.as(OUTSIDER).setCurrentScene(campaignId, 'scene-2')).toStrictEqual(
        fail('forbidden'),
      );
      expect(value(await fixture.as(OUTSIDER).currentScene(campaignId))).toBeNull();
      expect(value(await gm.currentScene(campaignId))).toBe('scene-1');
    });

    test('the export holds the dossiers of the campaigns the person runs, and nothing else', async () => {
      const { fixture, campaignId, gm } = table();
      const second = fixture.campaign(GM);
      const elses = fixture.campaign(OUTSIDER);
      await gm.save(campaignId, makeDossier({ title: 'Primera' }), 0);
      await gm.save(second, makeDossier({ title: 'Segunda' }), 0);
      await gm.save(campaignId, makeDossier({ title: 'Primera, otra vez' }), 1);
      await fixture.as(OUTSIDER).save(elses, makeDossier({ title: 'Ajena' }), 0);
      const exported = value(await gm.exportMine());
      expect(
        exported.map(({ campaignId: id, dossier, version }) => [
          id,
          (dossier as { title: string }).title,
          version,
        ]),
      ).toStrictEqual([
        [second, 'Segunda', 1],
        [campaignId, 'Primera, otra vez', 2],
      ]);
      for (const item of exported) expect(item.updatedAt).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
    });

    test('a player has nothing to export', async () => {
      const { fixture, campaignId, gm } = table();
      await gm.save(campaignId, makeDossier(), 0);
      expect(value(await fixture.as(PLAYER).exportMine())).toStrictEqual([]);
    });
  });
}
