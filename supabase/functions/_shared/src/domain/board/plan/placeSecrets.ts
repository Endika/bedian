// Generated from src/domain/board/plan/placeSecrets.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import { DEFAULT_CLUE_FEET, type PlacedProp, type Zone } from '../GridMap.ts';
import { propCells } from '../props.ts';
import { KNOWN_TRAPS } from '../secrets/knownTraps.ts';
import { randomFrom } from './furnishRooms.ts';
import type { PlanRoom, PlanSecret } from './RoomPlan.ts';

export type SecretsInput = {
  rooms: readonly PlanRoom[];
  width: number;
  doorCells: readonly Cell[];
  props: readonly PlacedProp[];
  secrets: readonly PlanSecret[];
};

const SECRET_NAME = 'Secreto';

/**
 * The cell is chosen here, never by the model: no door, prop or other hidden thing, by `seed`. A
 * trap takes name, save and damage from the catalogue and only the DC from the plan. One with no
 * cell left is not placed.
 */
export function placeSecrets(input: SecretsInput, seed: number, newId: () => string): Zone[] {
  const random = randomFrom(seed);
  const taken = new Set<number>([
    ...input.doorCells.map(({ x, y }) => y * input.width + x),
    ...input.props.flatMap((prop) => propCells(prop).map(({ x, y }) => y * input.width + x)),
  ]);
  const zones: Zone[] = [];
  let secrets = 0;
  for (const { room, kind, trap, text, dc } of input.secrets) {
    const place = input.rooms.find((candidate) => candidate.id === room) as PlanRoom;
    const free: number[] = [];
    for (let y = place.y; y < place.y + place.height; y++) {
      for (let x = place.x; x < place.x + place.width; x++) {
        if (!taken.has(y * input.width + x)) free.push(y * input.width + x);
      }
    }
    if (free.length === 0) continue;
    const cell = free[random() % free.length] as number;
    taken.add(cell);
    const known = KNOWN_TRAPS.find(({ id }) => id === trap);
    if (kind === 'secret') secrets++;
    zones.push({
      id: newId(),
      kind,
      name: known?.name ?? `${SECRET_NAME} ${secrets}`,
      dc,
      skillId: known?.skillId ?? null,
      cells: [cell],
      clue: { text, sense: 'sight', feet: DEFAULT_CLUE_FEET },
      ...(known ? { trap: { ...known.trap } } : {}),
    });
  }
  return zones;
}
