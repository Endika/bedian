import { libraryFullMessage, type Shelf } from '../campaign/dossier/placeMap';
import { blankMap } from './editor/blankMap';
import type { MapRepository, MapSummary } from './MapRepository';
import { mapErrorMessage } from './messages';

export type BlankMapOutcome = { ok: true; map: MapSummary } | { ok: false; message: string };

/** A blank map of `columns` × `rows` cells kept in the library under `name`, or the reason there is none. */
export async function addBlankMap(
  maps: MapRepository,
  shelf: Shelf,
  name: string,
  columns: number,
  rows: number,
): Promise<BlankMapOutcome> {
  const full = await libraryFullMessage(shelf, maps);
  if (full !== null) return { ok: false, message: full };
  const id = crypto.randomUUID();
  const made = await maps.create({ id, name, map: blankMap(columns, rows) });
  if (!made.ok) return { ok: false, message: mapErrorMessage(made.error) };
  return {
    ok: true,
    map: { id, name, width: columns, height: rows, updatedAt: made.value.updatedAt },
  };
}
