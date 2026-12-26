import type { GridMap } from '../../../domain/board/GridMap';
import type { MapRepository } from '../MapRepository';
import { packMap } from '../mapCodec';
import { mapErrorMessage } from '../messages';
import { type DraftStore, type MapDraftRecord, NEVER_SAVED } from './draftStore';

export type EditorStart = {
  name: string;
  saved: GridMap | null;
  map: GridMap;
  baseUpdatedAt: string;
  stale: boolean;
};

/** `orphan` is the draft of a deleted map, which must not be dropped without asking. */
export type EditorLoad =
  { ok: true; start: EditorStart } | { ok: false; message: string; orphan: MapDraftRecord | null };

const sameMap = (a: GridMap, b: GridMap): boolean =>
  JSON.stringify(packMap(a)) === JSON.stringify(packMap(b)) &&
  a.background?.assetId === b.background?.assetId;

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

/** A local draft wins: it holds changes never saved; offline it is all there is. */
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
