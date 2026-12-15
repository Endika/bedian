// Generated from src/application/board/generated/mapJson.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GeneratedMap } from '../../campaign/dossier/CampaignWriter.ts';
import { fromRecord, isMapName, toColumns } from '../mapCodec.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** What the `gm` function answers: the name of the place and the map as the store keeps it, without its background. */
export function mapToJson({ name, map }: GeneratedMap): {
  name: string;
  schemaVersion: number;
  data: unknown;
} {
  const { schemaVersion, data } = toColumns(map);
  return { name, schemaVersion, data };
}

/** The map an answer holds, or null when its name is not one a map may have or its data is not a map the rules accept. */
export function mapFromJson(value: unknown): GeneratedMap | null {
  if (!isRecord(value) || typeof value.name !== 'string' || !isMapName(value.name)) return null;
  const stored = fromRecord({
    id: '',
    name: value.name,
    schemaVersion: value.schemaVersion as number,
    data: value.data,
    backgroundAssetId: null,
    updatedAt: '',
  });
  return stored && { name: stored.name, map: stored.map };
}
