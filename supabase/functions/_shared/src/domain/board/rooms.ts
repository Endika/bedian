// Generated from src/domain/board/rooms.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GridMap } from './GridMap.ts';

export type NamedRoom = { name: string; cells: readonly number[] };

export const roomsOf = ({ zones }: Pick<GridMap, 'zones'>): NamedRoom[] =>
  zones.filter(({ kind }) => kind === 'area').map(({ name, cells }) => ({ name, cells }));
