import type { RoomPlan } from '../../../../src/domain/board/plan/RoomPlan';

/** What a model would write: a cell of corridor between two rooms, a locked door and two lights. */
export const RAW_PLAN = {
  name: 'Cripta del pantano',
  ambientLight: 'dark',
  rooms: [
    { id: 'r1', name: 'Entrada', x: 0, y: 0, width: 6, height: 4 },
    { id: 'r2', name: 'Pasillo', x: 6, y: 1, width: 5, height: 2 },
    { id: 'r3', name: 'Sala del altar', x: 11, y: 0, width: 7, height: 6 },
  ],
  doors: [
    { from: 'r1', to: 'r2', state: 'open' },
    { from: 'r2', to: 'r3', state: 'locked' },
  ],
  lights: [
    { room: 'r1', kind: 'torch' },
    { room: 'r3', kind: 'lantern', x: 14, y: 2 },
  ],
};

export const PLAN: RoomPlan = {
  name: 'Cripta del pantano',
  ambientLight: 'dark',
  rooms: RAW_PLAN.rooms.map((room) => ({ ...room, material: null })),
  doors: [
    { from: 'r1', to: 'r2', state: 'open' },
    { from: 'r2', to: 'r3', state: 'locked' },
  ],
  lights: [
    { room: 'r1', kind: 'torch', at: null },
    { room: 'r3', kind: 'lantern', at: { x: 14, y: 2 } },
  ],
};

/** A copy of the raw plan with some fields replaced, to break one thing at a time. */
export const rawWith = (over: Record<string, unknown>) => ({
  ...structuredClone(RAW_PLAN),
  ...over,
});
