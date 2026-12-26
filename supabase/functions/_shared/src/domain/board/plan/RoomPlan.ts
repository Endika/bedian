// Generated from src/domain/board/plan/RoomPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AmbientLight, DoorState } from '../GridMap.ts';
import type { PlanMaterial } from './roomMaterial.ts';

export const LIGHT_KINDS = ['torch', 'lantern', 'candle', 'light-spell'] as const;
export type LightKind = (typeof LIGHT_KINDS)[number];

/** `none` is no wall at all between them, as open ground. */
export type PlanDoorState = DoorState | 'none';
export const PLAN_DOOR_STATES: readonly PlanDoorState[] = ['closed', 'open', 'locked', 'none'];

/** The prompt tells the model the same figures. */
export const PLAN_LIMITS = {
  rooms: 12,
  doors: 24,
  lights: 16,
  propsPerRoom: 8,
  props: 60,
  /** Traps and secrets together. */
  secrets: 6,
  propCount: 8,
  /** In cells. */
  roomSide: 30,
  /** In cells from the corner of the plan. */
  coordinate: 60,
  idLength: 16,
  roomName: 40,
  mapName: 80,
} as const;

/** Corridors are rooms one or two cells wide. */
export type PlanRoom = {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Null is the plain ground of the map. */
  material: PlanMaterial | null;
};

/** `secret` is written only when true: hidden until found, and no way in. */
export type PlanDoor = { from: string; to: string; state: PlanDoorState; secret?: true };

export type PlanLight = { room: string; kind: LightKind; at: { x: number; y: number } | null };

/** What the model means by where the props go; the program finds the cells. */
export const PROP_PLACES = ['center', 'wall', 'corner', 'row', 'scatter', 'door-side'] as const;
export type PropPlace = (typeof PROP_PLACES)[number];

export type PlanProp = { room: string; prop: string; count: number; place: PropPlace };

export const SECRET_KINDS = ['trap', 'secret'] as const;
export type SecretKind = (typeof SECRET_KINDS)[number];

/**
 * `trap` is an SRD catalogue id, only for a trap; `text` is what whoever finds it is told and `dc`
 * how hard to notice. The program chooses cell and damage.
 */
export type PlanSecret = {
  room: string;
  kind: SecretKind;
  trap?: string;
  text: string;
  dc: number;
};

/**
 * All a model is asked for: walls, floor and map size are worked out from it, never written by the
 * model.
 */
export type RoomPlan = {
  name: string;
  ambientLight: AmbientLight;
  rooms: readonly PlanRoom[];
  doors: readonly PlanDoor[];
  lights: readonly PlanLight[];
  props?: readonly PlanProp[];
  secrets?: readonly PlanSecret[];
};

export type PlanIssue = { path: string; reason: string; detail?: string };
