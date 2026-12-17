import { edgeAt } from '../../../domain/board/doors';
import { applyEdgeChanges, type EdgeChange } from '../../../domain/board/edgeChanges';
import type { EdgeAddress } from '../../../domain/board/edges';
import { sameEdge } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import type { MapRepository, StoredMap } from '../MapRepository';

/**
 * The map of the library that a board was made from, when edges can still be carried back to it: the
 * board names one, the person still has it, and it still has the size the board was made at, which is
 * what makes an edge address mean the same place in both. Otherwise null, and nothing is offered.
 */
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

/**
 * What the original lacks of the edges the game master touched at the table: for each of them that is
 * not the same on the original, the edge as the board has it now. An edge put back as it was, or that
 * the original already has, is not there.
 */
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
  | { ok: true; stored: StoredMap }
  | { ok: false; error: 'conflict' | 'unreadable' | 'failed' };

/**
 * Applies the changes to the original map and stores it, only if it is still the version that was read:
 * a map that was edited elsewhere in between is a conflict, and nothing is written.
 */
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
