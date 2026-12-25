import type { GridMap } from './GridMap';

/** A room of the map as people call it: the cells of an area zone and its name. */
export type NamedRoom = { name: string; cells: readonly number[] };

/** The rooms of a map: its areas, and none of the zones that hide something. */
export const roomsOf = ({ zones }: Pick<GridMap, 'zones'>): NamedRoom[] =>
  zones.filter(({ kind }) => kind === 'area').map(({ name, cells }) => ({ name, cells }));
