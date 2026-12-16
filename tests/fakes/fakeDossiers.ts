import {
  type DossierError,
  type DossierRepository,
  type DossierResult,
  type ExportedDossier,
  NO_DOSSIER_VERSION,
} from '../../src/application/campaign/dossier/DossierRepository';
import { parseDossier } from '../../src/domain/campaign/dossier/parseDossier';
import type { FakeCampaignStore } from './fakeCampaigns';

type DossierRow = { data: unknown; version: number; updatedAt: string };

type FakeDossiersOptions = {
  campaigns: FakeCampaignStore;
  /** The clock the rows are stamped by. */
  now?: () => number;
  failWith?: DossierError;
};

export type FakeDossierStore = {
  as(userId: string): DossierRepository;
  /** The campaign ids that hold a dossier, as the database holds them. */
  stored(): readonly string[];
  /** Replaces what is stored for a campaign, as a write around the app would, keeping its version. */
  corrupt(campaignId: string, data: unknown): void;
  calls: string[];
};

/** What the table accepts: the same ceiling as its check. */
const FAKE_MAX_BYTES = 32_768;

const FORBIDDEN = { ok: false, error: 'forbidden' } as const;

/**
 * An in-memory store with the rules of the table and the function behind the Supabase adapter: only
 * a gm reads or saves, a save needs the version read, and the first needs none.
 */
export function createFakeDossierStore(options: FakeDossiersOptions): FakeDossierStore {
  const { campaigns } = options;
  const failure = options.failWith ? ({ ok: false, error: options.failWith } as const) : null;
  const rows = new Map<string, DossierRow>();
  const scenes = new Map<string, string>();
  const calls: string[] = [];
  const now = options.now ?? Date.now;

  return {
    calls,
    stored: () => [...rows.keys()],
    corrupt: (campaignId, data) => {
      const row = rows.get(campaignId);
      if (row) rows.set(campaignId, { ...row, data });
    },

    as(userId) {
      const gmOf = (campaignId: string) => campaigns.roleOf(campaignId, userId) === 'gm';
      const call = <T>(name: string, run: () => DossierResult<T>) => {
        calls.push(`${name}:${userId}`);
        return Promise.resolve(failure ?? run());
      };

      return {
        load: (campaignId) =>
          call('load', () => {
            const row = rows.get(campaignId);
            const seen = row && gmOf(campaignId) ? row : null;
            const parsed = seen ? parseDossier(seen.data) : null;
            const cleaned = parsed?.ok ? parsed.cleaned : [];
            return {
              ok: true,
              value: seen
                ? {
                    dossier: parsed?.ok ? parsed.dossier : null,
                    version: seen.version,
                    ...(cleaned.length > 0 ? { cleaned } : {}),
                  }
                : null,
            };
          }),

        save: (campaignId, dossier, version) =>
          call('save', () => {
            if (!gmOf(campaignId)) return FORBIDDEN;
            if (new TextEncoder().encode(JSON.stringify(dossier)).length > FAKE_MAX_BYTES) {
              return { ok: false, error: 'invalid' };
            }
            const row = rows.get(campaignId);
            if ((row?.version ?? NO_DOSSIER_VERSION) !== version) {
              return { ok: false, error: 'conflict' };
            }
            const next = version + 1;
            rows.set(campaignId, {
              data: structuredClone(dossier),
              version: next,
              updatedAt: new Date(now()).toISOString(),
            });
            return { ok: true, value: next };
          }),

        currentScene: (campaignId) =>
          call('currentScene', () => ({
            ok: true,
            value:
              campaigns.roleOf(campaignId, userId) === undefined
                ? null
                : (scenes.get(campaignId) ?? null),
          })),

        setCurrentScene: (campaignId, sceneId) =>
          call('setCurrentScene', () => {
            if (!gmOf(campaignId)) return FORBIDDEN;
            if (sceneId === null) scenes.delete(campaignId);
            else scenes.set(campaignId, sceneId);
            return { ok: true, value: null };
          }),

        exportMine: () =>
          call('exportMine', () => {
            const mine: ExportedDossier[] = [...rows]
              .filter(([campaignId]) => gmOf(campaignId))
              .map(([campaignId, row]) => ({
                campaignId,
                dossier: structuredClone(row.data),
                version: row.version,
                updatedAt: row.updatedAt,
              }))
              .sort(
                (a, b) =>
                  a.updatedAt.localeCompare(b.updatedAt) ||
                  a.campaignId.localeCompare(b.campaignId),
              );
            return { ok: true, value: mine };
          }),
      };
    },
  };
}
