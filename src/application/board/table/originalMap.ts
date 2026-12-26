import { edgeAt } from '../../../domain/board/doors';
import { applyEdgeChanges, type EdgeChange } from '../../../domain/board/edgeChanges';
import type { EdgeAddress } from '../../../domain/board/edges';
import { sameEdge } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import type { MapRepository, StoredMap } from '../MapRepository';

/** The size must be unchanged, so an edge address means the same place in both. Null otherwise. */
export async function findOriginal(
  maps: MapRepository,
  sourceMapId: string | null | undefined,
  board: GridMap,
): Promise<StoredMap | null> {
  if (!sourceMapId) return null;
  const found = await maps.get(sourceMapId);
  if (!found.ok || found.value === null) return null;
  const { map } = found.value;
  return map.width === board.width && map.height === board.height ? found.value : null;
}

/** Edges put back, or already in the original, are left out. */
export function pendingForOriginal(
  board: GridMap,
  original: GridMap,
  touched: readonly EdgeAddress[],
): EdgeChange[] {
  const changes: EdgeChange[] = [];
  for (const edge of touched) {
    const now = edgeAt(board, edge);
    const there = edgeAt(original, edge);
    if (now && there && !sameEdge(now, there)) changes.push({ edge, to: now });
  }
  return changes;
}

export type OriginalSaved =
  { ok: true; stored: StoredMap } | { ok: false; error: 'conflict' | 'unreadable' | 'failed' };

/** An edit made elsewhere since the read is a conflict and nothing is written. */
export async function saveToOriginal(
  maps: MapRepository,
  original: StoredMap,
  changes: readonly EdgeChange[],
): Promise<OriginalSaved> {
  const applied = applyEdgeChanges(original.map, changes);
  if (!applied) return { ok: false, error: 'unreadable' };
  const draft = { id: original.id, name: original.name, map: applied.map };
  const saved = await maps.update(draft, original.updatedAt);
  if (saved.ok) return { ok: true, stored: { ...draft, updatedAt: saved.value.updatedAt } };
  return { ok: false, error: saved.error === 'conflict' ? 'conflict' : 'failed' };
}
