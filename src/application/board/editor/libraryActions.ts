import { MAP_NAME_MAX_LENGTH, type MapRepository, type MapStoreError } from '../MapRepository';
import { blankMap } from './blankMap';
import type { DraftStore, MapDraftRecord } from './draftStore';

export type ActionResult = { ok: true } | { ok: false; error: MapStoreError };

const COPY_SUFFIX = ' (copia)';

export const copyName = (name: string): string =>
  `${[...name].slice(0, MAP_NAME_MAX_LENGTH - [...COPY_SUFFIX].length).join('')}${COPY_SUFFIX}`;

export async function createMap(
  maps: MapRepository,
  id: string,
  name: string,
  width: number,
  height: number,
): Promise<ActionResult> {
  const result = await maps.create({ id, name, map: blankMap(width, height) });
  return result.ok ? { ok: true } : result;
}

/**
 * A draft from the renamed version moves to the new one, so a rename alone never conflicts its
 * save.
 */
export async function renameMap(
  maps: MapRepository,
  drafts: DraftStore,
  id: string,
  name: string,
): Promise<ActionResult> {
  const current = await maps.get(id);
  if (!current.ok) return current;
  if (current.value === null) return { ok: false, error: 'not_found' };
  const result = await maps.update({ id, name, map: current.value.map }, current.value.updatedAt);
  if (!result.ok) return result;
  const draft = drafts.load(id);
  if (draft?.baseUpdatedAt === current.value.updatedAt) {
    drafts.save(id, { ...draft, name, baseUpdatedAt: result.value.updatedAt });
  }
  return { ok: true };
}

export async function saveDraftAsNewMap(
  maps: MapRepository,
  drafts: DraftStore,
  oldId: string,
  newId: string,
  draft: MapDraftRecord,
): Promise<ActionResult> {
  const result = await maps.create({ id: newId, name: draft.name, map: draft.map });
  if (!result.ok) return result;
  drafts.clear(oldId);
  return { ok: true };
}

export async function duplicateMap(
  maps: MapRepository,
  id: string,
  copyId: string,
): Promise<ActionResult> {
  const current = await maps.get(id);
  if (!current.ok) return current;
  if (current.value === null) return { ok: false, error: 'not_found' };
  const { name, map } = current.value;
  const result = await maps.create({ id: copyId, name: copyName(name), map });
  return result.ok ? { ok: true } : result;
}
