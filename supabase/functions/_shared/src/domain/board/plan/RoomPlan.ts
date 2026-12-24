// Generated from src/domain/board/plan/RoomPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AmbientLight, DoorState } from '../GridMap.ts';
import type { PlanMaterial } from './roomMaterial.ts';

export const LIGHT_KINDS = ['torch', 'lantern', 'candle', 'light-spell'] as const;
export type LightKind = (typeof LIGHT_KINDS)[number];

/** How two rooms are joined: by a door in that state, or by `none`, with no wall at all between them, as open ground is. */
export type PlanDoorState = DoorState | 'none';
export const PLAN_DOOR_STATES: readonly PlanDoorState[] = ['closed', 'open', 'locked', 'none'];

/** What a plan may hold; the prompt tells the model the same figures. */
export const PLAN_LIMITS = {
  rooms: 12,
  doors: 24,
  lights: 16,
  /** The entries of furnishing of one room, and of the whole plan. */
  propsPerRoom: 8,
  props: 60,
  /** The hidden things of a plan: traps and secrets, in all. */
  secrets: 6,
  /** How many of one kind of prop an entry may ask for. */
  propCount: 8,
  /** The side of a room, in cells. */
  roomSide: 30,
  /** The farthest a room may start from the corner of the plan, in cells. */
  coordinate: 60,
  idLength: 16,
  roomName: 40,
  mapName: 80,
} as const;

/** A rectangle of floor. The corridors are rooms that are one or two cells wide. */
export type PlanRoom = {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** What the floor of the room is made of, or null for the plain ground of the map. */
  material: PlanMaterial | null;
};

/** A door in the wall that two rooms share, or the lack of that wall; `secret` is written only when it is one: it hides until it is found and is no way in. */
export type PlanDoor = { from: string; to: string; state: PlanDoorState; secret?: true };

/** A light in a room; `at` is a cell inside it, or null for its middle. */
export type PlanLight = { room: string; kind: LightKind; at: { x: number; y: number } | null };

/** What the model means by where in a room the props go; the program finds the cells. */
export const PROP_PLACES = ['center', 'wall', 'corner', 'row', 'scatter', 'door-side'] as const;
export type PropPlace = (typeof PROP_PLACES)[number];

/** Furnishing of a room: `count` props of the catalogue id `prop`, laid out as `place` says. */
export type PlanProp = { room: string; prop: string; count: number; place: PropPlace };

/** What a hidden thing of a room may be: a trap that goes off when someone steps on it, or something hidden without more. */
export const SECRET_KINDS = ['trap', 'secret'] as const;
export type SecretKind = (typeof SECRET_KINDS)[number];

/**
 * A hidden thing in a room, as the model means it: `trap` is the id of a trap of the SRD catalogue, only for a trap, `text` is
 * what whoever finds it is told, and `dc` how hard it is to notice. The cell and the damage are the program's.
 */
export type PlanSecret = {
  room: string;
  kind: SecretKind;
  trap?: string;
  text: string;
  dc: number;
};

/**
 * A place described as rooms, doors and lights, which is all a model is asked for: the walls, the
 * floor and the size of the map are worked out from it, never written by the model.
 */
export type RoomPlan = {
  name: string;
  ambientLight: AmbientLight;
  rooms: readonly PlanRoom[];
  doors: readonly PlanDoor[];
  lights: readonly PlanLight[];
  /** What furnishes the rooms; a plan may leave it out. */
  props?: readonly PlanProp[];
  /** The traps and secrets, only in a plan that was asked for them. */
  secrets?: readonly PlanSecret[];
};

/** A thing wrong with a plan, said so that the model can fix it. */
export type PlanIssue = { path: string; reason: string; detail?: string };
