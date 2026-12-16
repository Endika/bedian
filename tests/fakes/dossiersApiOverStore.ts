import type {
  DossierError,
  DossierResult,
} from '../../src/application/campaign/dossier/DossierRepository';
import type { SupabaseDossiersApi } from '../../src/infrastructure/supabase/supabaseDossiers';
import type { FakeDossierStore } from './fakeDossiers';

const CODES: Record<DossierError, string> = {
  forbidden: '42501',
  conflict: '40001',
  invalid: '23514',
  network: '',
  unknown: 'XX000',
};

const unreachable = { message: 'TypeError: Failed to fetch', code: '' };

/** What the table and the functions of the database answer, built from the answers of the in-memory store, so the adapter can be held to the same contract. */
export function dossiersApiOverStore(store: FakeDossierStore, userId: string): SupabaseDossiersApi {
  const dossiers = store.as(userId);
  const reply = <T>(result: DossierResult<T>, data: unknown) =>
    result.ok
      ? { data, error: null }
      : {
          data: null,
          error: result.error === 'network' ? unreachable : { code: CODES[result.error] },
        };

  const from = (table: string) => ({
    select: (columns: string) => ({
      eq: (column: string, campaignId: string) => ({
        maybeSingle: async () => {
          if (table === 'campaigns') {
            if (columns !== 'current_scene_id' || column !== 'id')
              throw new Error('unexpected query');
            const scene = await dossiers.currentScene(campaignId);
            return reply(scene, scene.ok && { current_scene_id: scene.value });
          }
          if (
            table !== 'campaign_dossiers' ||
            columns !== 'data, version' ||
            column !== 'campaign_id'
          ) {
            throw new Error('unexpected query');
          }
          const loaded = await dossiers.load(campaignId);
          return reply(
            loaded,
            loaded.ok &&
              loaded.value && { data: loaded.value.dossier, version: loaded.value.version },
          );
        },
      }),
    }),
  });

  const rpc = async (fn: string, args: Record<string, unknown> = {}) => {
    switch (fn) {
      case 'dossier_save': {
        const saved = await dossiers.save(
          args.p_campaign as string,
          args.p_data as never,
          args.p_version as number,
        );
        return reply(saved, saved.ok && saved.value);
      }
      case 'campaign_set_current_scene': {
        const set = await dossiers.setCurrentScene(
          args.p_campaign as string,
          args.p_scene as string | null,
        );
        return reply(set, null);
      }
      case 'export_dossiers': {
        const mine = await dossiers.exportMine();
        return reply(
          mine,
          mine.ok &&
            mine.value.map((item) => ({
              campaign_id: item.campaignId,
              data: item.dossier,
              version: item.version,
              updated_at: item.updatedAt,
            })),
        );
      }
      default:
        throw new Error(`unknown function ${fn}`);
    }
  };
  return {
    from: from as unknown as SupabaseDossiersApi['from'],
    rpc: rpc as unknown as SupabaseDossiersApi['rpc'],
  };
}
