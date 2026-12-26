import type { GridMap } from './GridMap';

export type NamedRoom = { name: string; cells: readonly number[] };

export const roomsOf = ({ zones }: Pick<GridMap, 'zones'>): NamedRoom[] =>
  zones.filter(({ kind }) => kind === 'area').map(({ name, cells }) => ({ name, cells }));
