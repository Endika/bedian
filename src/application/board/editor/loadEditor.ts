import type { GridMap } from '../../../domain/board/GridMap';
import type { MapRepository } from '../MapRepository';
import { packMap } from '../mapCodec';
import { mapErrorMessage } from '../messages';
import { type DraftStore, type MapDraftRecord, NEVER_SAVED } from './draftStore';

/** What the editor opens with: the map as stored (null when it could not be reached), the map to edit, and the version it started from. */
export type EditorStart = {
  name: string;
  saved: GridMap | null;
  map: GridMap;
  baseUpdatedAt: string;
  /** Whether the draft started from an older version than the stored map has now. */
  stale: boolean;
};

/** `orphan` is the draft of a map that no longer exists, which must not be dropped without asking. */
export type EditorLoad =
  | { ok: true; start: EditorStart }
  | { ok: false; message: string; orphan: MapDraftRecord | null };

const sameMap = (a: GridMap, b: GridMap): boolean =>
  JSON.stringify(packMap(a)) === JSON.stringify(packMap(b)) &&
  a.background?.assetId === b.background?.assetId;

/** The editor started from a draft alone: there is no stored map to compare it with. */
const fromDraft = (draft: MapDraftRecord): EditorLoad => ({
  ok: true,
  start: {
    name: draft.name,
    saved: null,
    map: draft.map,
    baseUpdatedAt: draft.baseUpdatedAt,
    stale: false,
  },
});

/**
 * Opens a map for editing. A local draft wins over the stored map, because it holds changes that were
 * never saved; with no connection a draft is all there is, and the map opens from it. So does the
 * draft of a map that was never stored, such as one the AI drew.
 */
export async function loadEditor(
  maps: MapRepository,
  drafts: DraftStore,
  id: string,
): Promise<EditorLoad> {
  const result = await maps.get(id);
  const draft = drafts.load(id);

  if (!result.ok) {
    if (result.error === 'network' && draft) return fromDraft(draft);
    return { ok: false, message: mapErrorMessage(result.error), orphan: null };
  }

  const stored = result.value;
  if (stored === null && draft?.baseUpdatedAt === NEVER_SAVED) return fromDraft(draft);
  if (stored === null) {
    return { ok: false, message: mapErrorMessage('not_found'), orphan: draft };
  }
  if (draft && !(draft.baseUpdatedAt === stored.updatedAt && sameMap(draft.map, stored.map))) {
    return {
      ok: true,
      start: {
        name: stored.name,
        saved: stored.map,
        map: draft.map,
        baseUpdatedAt: draft.baseUpdatedAt,
        stale: draft.baseUpdatedAt !== stored.updatedAt,
      },
    };
  }
  drafts.clear(id);
  return {
    ok: true,
    start: {
      name: stored.name,
      saved: stored.map,
      map: stored.map,
      baseUpdatedAt: stored.updatedAt,
      stale: false,
    },
  };
}
