// Generated from src/domain/board/plan/placeSecrets.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import type { PlacedProp, Zone } from '../GridMap.ts';
import { propCells } from '../props.ts';
import { SRD_TRAPS } from '../secrets/srdTraps.ts';
import { randomFrom } from './furnishRooms.ts';
import type { PlanRoom, PlanSecret } from './RoomPlan.ts';

export type SecretsInput = {
  /** The rooms with their cells as the map has them. */
  rooms: readonly PlanRoom[];
  /** The width of the map, to turn a cell into its index. */
  width: number;
  /** The cells on both sides of every door, which stay clear. */
  doorCells: readonly Cell[];
  props: readonly PlacedProp[];
  secrets: readonly PlanSecret[];
};

const SECRET_NAME = 'Secreto';
/** How far from the cell the clue of a hidden thing reaches, the distance a hand-made clue starts from. */
const CLUE_FEET = 10;

/**
 * The zones of the hidden things of a plan. The model chose the room and the trap; the cell is chosen here, never by the model:
 * one that is no door cell, no prop and not another hidden thing's, picked with `seed` so that a plan always gives the same map.
 * A trap takes its name, its saving throw and its damage from the catalogue, and only its difficulty to notice from the plan.
 * A thing in a room with no cell left is not placed.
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
    const known = SRD_TRAPS.find(({ id }) => id === trap);
    if (kind === 'secret') secrets++;
    zones.push({
      id: newId(),
      kind,
      name: known?.name ?? `${SECRET_NAME} ${secrets}`,
      dc,
      skillId: known?.skillId ?? null,
      cells: [cell],
      clue: { text, sense: 'sight', feet: CLUE_FEET },
      ...(known ? { trap: { ...known.trap } } : {}),
    });
  }
  return zones;
}
