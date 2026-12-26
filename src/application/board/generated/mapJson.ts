import { isObject } from '../../../domain/shared/schema';
import type { GeneratedMap } from '../../campaign/dossier/CampaignWriter';
import { isMapName, mapOfColumns, toColumns } from '../mapCodec';

export function mapToJson({ name, map }: GeneratedMap): {
  name: string;
  schemaVersion: number;
  data: unknown;
} {
  const { schemaVersion, data } = toColumns(map);
  return { name, schemaVersion, data };
}

/** Null when the name is not valid or the rules reject the map. */
export function mapFromJson(value: unknown): GeneratedMap | null {
  if (!isObject(value) || typeof value.name !== 'string' || !isMapName(value.name)) return null;
  const map = mapOfColumns({
    schemaVersion: value.schemaVersion as number,
    data: value.data,
    backgroundAssetId: null,
  });
  return map && { name: value.name, map };
}
