// Generated from src/domain/board/plan/parseRoomPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../cleanText.ts';
import { AMBIENT_LIGHTS, type AmbientLight, type DoorState, MAX_SIDE } from '../GridMap.ts';
import {
  LIGHT_KINDS,
  type LightKind,
  PLAN_DOOR_STATES,
  PLAN_LIMITS,
  type PlanDoor,
  type PlanIssue,
  type PlanLight,
  type PlanRoom,
  type RoomPlan,
} from './RoomPlan.ts';
import { materialForRoomName, PLAN_MATERIALS, type PlanMaterial } from './roomMaterial.ts';
import { sharedWall } from './sharedWall.ts';

export type PlanResult = { ok: true; plan: RoomPlan } | { ok: false; issues: readonly PlanIssue[] };

const ID = /^[A-Za-z0-9_-]+$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isInt = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** The text without the spaces around it, if it is one clean line of at most `max` characters. */
function line(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text !== '' && [...text].length <= max && isCleanText(text) ? text : null;
}

/** A list of at most `max` records, or the issue that says why not. */
function records(
  value: unknown,
  path: string,
  max: number,
  issues: PlanIssue[],
  min = 0,
): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    issues.push({ path, reason: 'expected_a_list', detail: `${min} to ${max} items` });
    return [];
  }
  return value.flatMap((item, index) => {
    if (isRecord(item)) return [item];
    issues.push({ path: `${path}[${index}]`, reason: 'expected_an_object' });
    return [];
  });
}

/**
 * The material the model chose for a room. It is the model's guess at a detail, so a missing or unknown
 * one is not an error: the name of the room says what is likely, or nothing, and the floor stays plain.
 */
function materialOf(chosen: unknown, name: string | null): PlanMaterial | null {
  const known = PLAN_MATERIALS.find((material) => material === chosen);
  return known ?? (name === null ? null : materialForRoomName(name));
}

function readRooms(raw: unknown, issues: PlanIssue[]): PlanRoom[] {
  const seen = new Set<string>();
  return records(raw, 'rooms', PLAN_LIMITS.rooms, issues, 1).map((item, index) => {
    const path = `rooms[${index}]`;
    const { id, x, y, width, height } = item;
    const name = line(item.name, PLAN_LIMITS.roomName);
    if (typeof id !== 'string' || id.length > PLAN_LIMITS.idLength || !ID.test(id)) {
      issues.push({ path: `${path}.id`, reason: 'invalid_id' });
    } else if (seen.has(id)) {
      issues.push({ path: `${path}.id`, reason: 'repeated_id', detail: id });
    } else {
      seen.add(id);
    }
    if (name === null) issues.push({ path: `${path}.name`, reason: 'invalid_name' });
    for (const [field, value, min, max] of [
      ['x', x, 0, PLAN_LIMITS.coordinate],
      ['y', y, 0, PLAN_LIMITS.coordinate],
      ['width', width, 1, PLAN_LIMITS.roomSide],
      ['height', height, 1, PLAN_LIMITS.roomSide],
    ] as const) {
      if (!isInt(value, min, max)) {
        issues.push({
          path: `${path}.${field}`,
          reason: 'out_of_range',
          detail: `${min} to ${max}`,
        });
      }
    }
    return {
      id,
      name,
      x,
      y,
      width,
      height,
      material: materialOf(item.material, name),
    } as unknown as PlanRoom;
  });
}

const overlaps = (a: PlanRoom, b: PlanRoom): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The rooms that cover cells of another, and the plan if it is too big for a map. */
function layoutIssues(rooms: readonly PlanRoom[]): PlanIssue[] {
  const issues = rooms.flatMap((room, index) =>
    rooms
      .slice(0, index)
      .filter((other) => overlaps(room, other))
      .map((other) => ({
        path: `rooms[${index}]`,
        reason: 'overlaps_a_room',
        detail: other.id,
      })),
  );
  const span = (start: (room: PlanRoom) => number, size: (room: PlanRoom) => number) =>
    Math.max(...rooms.map((room) => start(room) + size(room))) -
    Math.min(...rooms.map((room) => start(room)));
  // A cell of margin on each side.
  if (
    span(
      (r) => r.x,
      (r) => r.width,
    ) +
      2 >
      MAX_SIDE ||
    span(
      (r) => r.y,
      (r) => r.height,
    ) +
      2 >
      MAX_SIDE
  ) {
    issues.push({ path: 'rooms', reason: 'plan_too_big', detail: `${MAX_SIDE - 2} cells at most` });
  }
  return issues;
}

function readDoors(raw: unknown, rooms: readonly PlanRoom[], issues: PlanIssue[]): PlanDoor[] {
  const byId = new Map(rooms.map((room) => [room.id, room]));
  const pairs = new Set<string>();
  const items = raw === undefined ? [] : records(raw, 'doors', PLAN_LIMITS.doors, issues);
  const doors: PlanDoor[] = [];
  items.forEach((item, index) => {
    const path = `doors[${index}]`;
    const from = byId.get(item.from as string);
    const to = byId.get(item.to as string);
    const state = item.state ?? 'closed';
    if (!from || !to) {
      issues.push({
        path,
        reason: 'unknown_room',
        detail: `${String(item.from)}, ${String(item.to)}`,
      });
      return;
    }
    const key = [from.id, to.id].sort().join('|');
    const problem =
      from === to
        ? 'joins_a_room_to_itself'
        : pairs.has(key)
          ? 'repeated_door'
          : sharedWall(from, to).length === 0
            ? 'rooms_share_no_wall'
            : !PLAN_DOOR_STATES.includes(state as DoorState)
              ? 'invalid_state'
              : null;
    if (problem) {
      issues.push({ path, reason: problem, detail: `${from.id}, ${to.id}` });
      return;
    }
    pairs.add(key);
    doors.push({ from: from.id, to: to.id, state: state as DoorState });
  });
  return doors;
}

function readLights(raw: unknown, rooms: readonly PlanRoom[], issues: PlanIssue[]): PlanLight[] {
  const byId = new Map(rooms.map((room) => [room.id, room]));
  const items = raw === undefined ? [] : records(raw, 'lights', PLAN_LIMITS.lights, issues);
  const lights: PlanLight[] = [];
  items.forEach((item, index) => {
    const path = `lights[${index}]`;
    const room = byId.get(item.room as string);
    const { x, y } = item;
    if (!room) {
      issues.push({ path, reason: 'unknown_room', detail: String(item.room) });
      return;
    }
    if (!LIGHT_KINDS.includes(item.kind as LightKind)) {
      issues.push({ path: `${path}.kind`, reason: 'invalid_kind' });
      return;
    }
    const at = x === undefined && y === undefined ? null : { x, y };
    const inside =
      at === null ||
      (isInt(x, room.x, room.x + room.width - 1) && isInt(y, room.y, room.y + room.height - 1));
    if (!inside) {
      issues.push({ path, reason: 'outside_its_room', detail: room.id });
      return;
    }
    lights.push({ room: room.id, kind: item.kind as LightKind, at: at as PlanLight['at'] });
  });
  return lights;
}

/** The rooms that cannot be reached from the first one through the doors. */
function unreachable(rooms: readonly PlanRoom[], doors: readonly PlanDoor[]): PlanRoom[] {
  const reached = new Set([(rooms[0] as PlanRoom).id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const { from, to } of doors) {
      if (reached.has(from) !== reached.has(to)) {
        reached.add(from).add(to);
        grew = true;
      }
    }
  }
  return rooms.filter((room) => !reached.has(room.id));
}

/**
 * Reads a plan from what a model wrote and checks it: the figures are in range, no room covers
 * another, every door is in a wall that its two rooms share, every light is in its room and every
 * room can be reached through the doors. It reports every problem it finds, not only the first.
 */
export function parseRoomPlan(raw: unknown): PlanResult {
  if (!isRecord(raw)) return { ok: false, issues: [{ path: '', reason: 'expected_an_object' }] };
  const issues: PlanIssue[] = [];
  const name = line(raw.name, PLAN_LIMITS.mapName);
  if (name === null) issues.push({ path: 'name', reason: 'invalid_name' });
  const light = raw.ambientLight ?? 'dim';
  if (!AMBIENT_LIGHTS.includes(light as AmbientLight)) {
    issues.push({ path: 'ambientLight', reason: 'invalid_light' });
  }
  const rooms = readRooms(raw.rooms, issues);
  if (issues.some((issue) => issue.path.startsWith('rooms'))) return { ok: false, issues };
  issues.push(...layoutIssues(rooms));
  const before = issues.length;
  const doors = readDoors(raw.doors, rooms, issues);
  const lights = readLights(raw.lights, rooms, issues);
  if (issues.length === before) {
    issues.push(
      ...unreachable(rooms, doors).map((room) => ({
        path: `rooms[${rooms.indexOf(room)}]`,
        reason: 'not_reachable_through_doors',
        detail: room.id,
      })),
    );
  }
  return issues.length === 0
    ? {
        ok: true,
        plan: { name: name as string, ambientLight: light as AmbientLight, rooms, doors, lights },
      }
    : { ok: false, issues };
}
