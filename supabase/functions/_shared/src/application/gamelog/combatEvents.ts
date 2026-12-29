// Generated from src/application/gamelog/combatEvents.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { AREA_SHAPES, type AreaShape } from '../../domain/board/areaCells.ts';
import {
  CLASS_FEATURES,
  type ClassFeatureId,
  RELENTLESS_ENDURANCE,
} from '../../domain/character/ClassFeatures.ts';
import {
  boolean,
  integer,
  isObject,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  string,
} from '../../domain/shared/schema.ts';
import { bounded, uuid } from './readers.ts';

/** Null for a creature the viewer cannot see. */
export type Signature = { tokenId: string; name: string };
export type Who = Signature | null;

export type CombatStep = 'start' | 'round' | 'turn' | 'end';
export type CombatRollKind = 'initiative' | 'attack' | 'save' | 'death_save' | 'check';
export type CombatOutcome = 'hit' | 'miss' | 'crit' | 'success' | 'failure';
export type CombatEffectKind =
  | 'damage'
  | 'heal'
  | 'down'
  | 'dying'
  | 'stable'
  | 'dead'
  | 'condition_on'
  | 'condition_off'
  | 'action';
export type CombatActionId =
  | 'dash'
  | 'disengage'
  | 'dodge'
  | 'grapple'
  | 'knock-down'
  | 'push'
  | ClassFeatureId
  | typeof RELENTLESS_ENDURANCE;

/** Set on the two versions of one line, for game master and party. */
type Twinned = { twin?: string };

export type CombatMarker = {
  kind: 'combat';
  combatId: string;
  step: CombatStep;
  round: number;
  who?: Who;
  group?: number;
  reason?: 'gm' | 'no_foes';
} & Twinned;

export type CombatRoll = {
  kind: 'combat_roll';
  rollId: string;
  what: CombatRollKind;
  who: Who;
  spec: string;
  total: number;
  natural?: number;
  label?: string;
  target?: Who;
  against?: number;
  outcome?: CombatOutcome;
  range?: 'melee' | 'ranged';
  damage?: { rollId: string; spec: string; total: number; damageTypeId: string };
  /** A miss has it too; `damage` only a hit. */
  damageTypeId?: string;
  surprised?: boolean;
  group?: number;
} & Twinned;

export type CombatEffect = {
  kind: 'combat_effect';
  what: CombatEffectKind;
  who: Who;
  by?: Who;
  amount?: number;
  damageTypeId?: string;
  conditionId?: string;
  actionId?: CombatActionId;
} & Twinned;

/** As the reader may be told. */
export type CombatArea = {
  kind: 'combat_area';
  who: Who;
  damageTypeId?: string;
  shape: AreaShape;
  cells: readonly number[];
} & Twinned;

export type CombatContent = CombatMarker | CombatRoll | CombatEffect | CombatArea;

const wireKey = (key: string): string =>
  key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

type Specs = Record<string, Parser<unknown>>;
type Read<R extends Specs, O extends Specs> = { [K in keyof R]: ReturnType<R[K]> } & {
  [K in keyof O]?: ReturnType<O[K]>;
};

/**
 * Exactly the required keys plus optional ones. camelCase specs read snake_case keys; absent stays
 * absent.
 */
const record =
  <R extends Specs, O extends Specs>(required: R, optional: O): Parser<Read<R, O>> =>
  (value) => {
    if (!isObject(value)) throw new Mismatch();
    const known = [...Object.keys(required), ...Object.keys(optional)].map(wireKey);
    if (!Object.keys(value).every((key) => known.includes(key))) throw new Mismatch();
    const read: Record<string, unknown> = {};
    for (const [key, parse] of Object.entries(required)) {
      read[key] = parse(value[wireKey(key)]);
    }
    for (const [key, parse] of Object.entries(optional)) {
      const wire = wireKey(key);
      if (Object.hasOwn(value, wire)) read[key] = parse(value[wire]);
    }
    return read as Read<R, O>;
  };

const who: Parser<Who> = nullable(record({ tokenId: uuid, name: bounded(1, 80) }, {}));

const outcome = literal<CombatOutcome>('hit', 'miss', 'crit', 'success', 'failure');

const damage = record(
  {
    rollId: string,
    spec: bounded(1, 64),
    total: integer,
    damageTypeId: string,
  },
  {},
);

const twin = { twin: uuid };

const marker = record(
  { combatId: uuid, step: literal<CombatStep>('start', 'round', 'turn', 'end'), round: integer },
  { who, group: integer, reason: literal<'gm' | 'no_foes'>('gm', 'no_foes'), ...twin },
);

const roll = record(
  {
    rollId: string,
    what: literal<CombatRollKind>('initiative', 'attack', 'save', 'death_save', 'check'),
    who,
    spec: bounded(1, 64),
    total: integer,
  },
  {
    natural: integer,
    label: bounded(1, 80),
    target: who,
    against: integer,
    outcome,
    range: literal<'melee' | 'ranged'>('melee', 'ranged'),
    damage,
    damageTypeId: string,
    surprised: boolean,
    group: integer,
    ...twin,
  },
);

const effect = record(
  {
    what: literal<CombatEffectKind>(
      'damage',
      'heal',
      'down',
      'dying',
      'stable',
      'dead',
      'condition_on',
      'condition_off',
      'action',
    ),
    who,
  },
  {
    by: who,
    amount: integer,
    damageTypeId: string,
    conditionId: string,
    actionId: literal<CombatActionId>(
      'dash',
      'disengage',
      'dodge',
      'grapple',
      'knock-down',
      'push',
      ...CLASS_FEATURES,
      RELENTLESS_ENDURANCE,
    ),
    ...twin,
  },
);

const area = record(
  {
    who,
    shape: literal<AreaShape>(...AREA_SHAPES),
    cells: list(integer),
  },
  { damageTypeId: string, ...twin },
);

export const COMBAT_BODIES: Readonly<Record<string, Parser<CombatContent>>> = {
  combat: (value) => ({ kind: 'combat', ...marker(value) }),
  combat_roll: (value) => ({ kind: 'combat_roll', ...roll(value) }),
  combat_effect: (value) => ({ kind: 'combat_effect', ...effect(value) }),
  combat_area: (value) => ({ kind: 'combat_area', ...area(value) }),
};
