import { addBlankMap } from '../../board/addBlankMap';
import type { BoardGateway } from '../../board/BoardGateway';
import { goToPlace } from '../../board/goToPlace';
import type { MapRepository, MapSummary } from '../../board/MapRepository';
import type { Shelf } from '../dossier/placeMap';

export const QUICK_MAP_COLUMNS = 30;
export const QUICK_MAP_ROWS = 20;
export const QUICK_MAP_NAME = 'Mapa en blanco';

export type QuickStartOutcome =
  { ok: true; boardId: string; made: MapSummary | null } | { ok: false; message: string };

export async function startOnMap(
  board: BoardGateway,
  campaignId: string,
  mapId: string,
): Promise<QuickStartOutcome> {
  const went = await goToPlace(board, campaignId, mapId);
  return went.ok
    ? { ok: true, boardId: went.boardId, made: null }
    : { ok: false, message: went.message };
}

/** A blank map no board came from is not left in the library. */
export async function startOnBlankMap(
  services: { board: BoardGateway; maps: MapRepository },
  campaignId: string,
  shelf: Shelf,
  mapId: string,
): Promise<QuickStartOutcome> {
  const blank = await addBlankMap(
    services.maps,
    shelf,
    mapId,
    QUICK_MAP_NAME,
    QUICK_MAP_COLUMNS,
    QUICK_MAP_ROWS,
  );
  if (!blank.ok) return blank;
  const started = await startOnMap(services.board, campaignId, blank.map.id);
  if (started.ok) return { ...started, made: blank.map };
  await services.maps.delete(blank.map.id);
  return started;
}
