import type {
  DossierRepository,
  ExportedDossier,
  StoredDossier,
} from '../../application/campaign/dossier/DossierRepository';
import { compactDossier, parseDossier } from '../../domain/campaign/dossier/parseDossier';
import { attempt as attemptOf, failure as failureOf, mapDossierError } from './errors';

export type DossierRow = { data: unknown; version: number };

export type ExportedDossierRow = DossierRow & { campaign_id: string; updated_at: string };

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SceneRow = { current_scene_id: unknown };

type FromDossiers = {
  select(columns: 'data, version'): {
    eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<DossierRow> };
  };
};

type FromCampaigns = {
  select(columns: 'current_scene_id'): {
    eq(column: 'id', value: string): { maybeSingle(): Reply<SceneRow> };
  };
};

export type SupabaseDossiersApi = {
  from(table: 'campaign_dossiers'): FromDossiers;
  from(table: 'campaigns'): FromCampaigns;
  rpc(
    fn: 'campaign_set_current_scene',
    args: { p_campaign: string; p_scene: string | null },
  ): Reply<unknown>;
  rpc(
    fn: 'dossier_save',
    args: { p_campaign: string; p_data: Record<string, unknown>; p_version: number },
  ): Reply<number>;
  rpc(fn: 'export_dossiers'): Reply<ExportedDossierRow[]>;
};

const failure = (error: unknown) => failureOf(error, mapDossierError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapDossierError);
const invalid = { ok: false, error: 'invalid' } as const;

/** The database has no such column yet: the web is deployed before its migration. */
const MISSING_COLUMN = '42703';

const isVersion = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 1;

/** What the database holds is read through the same limits as what a person writes; what does not pass is kept as unreadable, with its version. */
function toStored(row: DossierRow): StoredDossier | null {
  if (!isVersion(row.version)) return null;
  const parsed = parseDossier(row.data);
  if (!parsed.ok) return { dossier: null, version: row.version };
  const { dossier, cleaned } = parsed;
  return { dossier, version: row.version, ...(cleaned.length > 0 ? { cleaned } : {}) };
}

function toExported(row: ExportedDossierRow): ExportedDossier | null {
  return typeof row.campaign_id === 'string' &&
    typeof row.updated_at === 'string' &&
    isVersion(row.version)
    ? {
        campaignId: row.campaign_id,
        version: row.version,
        updatedAt: row.updated_at,
        dossier: row.data,
      }
    : null;
}

export function createSupabaseDossiers(api: SupabaseDossiersApi): DossierRepository {
  return {
    load: (campaignId) =>
      attempt(async () => {
        const { data, error } = await api
          .from('campaign_dossiers')
          .select('data, version')
          .eq('campaign_id', campaignId)
          .maybeSingle();
        if (error) return failure(error);
        if (data === null) return { ok: true, value: null };
        const stored = toStored(data);
        return stored ? { ok: true, value: stored } : failure(null);
      }),

    save: (campaignId, dossier, version) =>
      attempt(async () => {
        const parsed = parseDossier(dossier);
        if (!parsed.ok) return invalid;
        const { data, error } = await api.rpc('dossier_save', {
          p_campaign: campaignId,
          p_data: compactDossier(parsed.dossier),
          p_version: version,
        });
        if (error) return failure(error);
        return isVersion(data) ? { ok: true, value: data } : failure(null);
      }),

    currentScene: (campaignId) =>
      attempt(async () => {
        const { data, error } = await api
          .from('campaigns')
          .select('current_scene_id')
          .eq('id', campaignId)
          .maybeSingle();
        if ((error as { code?: unknown } | null)?.code === MISSING_COLUMN) {
          return { ok: true, value: null };
        }
        if (error) return failure(error);
        const scene = data?.current_scene_id ?? null;
        return scene === null || typeof scene === 'string'
          ? { ok: true, value: scene }
          : failure(null);
      }),

    setCurrentScene: (campaignId, sceneId) =>
      attempt(async () => {
        const { error } = await api.rpc('campaign_set_current_scene', {
          p_campaign: campaignId,
          p_scene: sceneId,
        });
        return error ? failure(error) : { ok: true, value: null };
      }),

    exportMine: () =>
      attempt(async () => {
        const { data, error } = await api.rpc('export_dossiers');
        if (error || !data) return failure(error);
        const exported: ExportedDossier[] = [];
        for (const row of data) {
          const item = toExported(row);
          if (!item) return failure(null);
          exported.push(item);
        }
        return { ok: true, value: exported };
      }),
  };
}
