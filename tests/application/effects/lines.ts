import type {
  CombatArea,
  CombatEffect,
  CombatRoll,
  Signature,
} from '../../../src/application/gamelog/combatEvents';
import type { EventVisibility, GameEvent } from '../../../src/application/gamelog/GameEvent';

export const aria: Signature = { tokenId: 'aria', name: 'Aria' };
export const goblin: Signature = { tokenId: 'goblin', name: 'Goblin' };
export const orc: Signature = { tokenId: 'orc', name: 'Orco' };
export const ogre: Signature = { tokenId: 'ogre', name: 'Ogro' };

type Options = { seq?: number; visibility?: EventVisibility };

const event = (content: GameEvent['content'], { seq = 1, visibility = 'all' }: Options = {}) =>
  ({
    seq,
    actor: { kind: 'ai_gm' },
    visibility,
    createdAt: '2027-01-01T00:00:00Z',
    content,
  }) satisfies GameEvent;

type Over<T> = { [K in keyof T]?: T[K] | undefined };

/** The line with `over` on it, and without the properties that are said to be undefined: a line never carries them. */
const made = <T extends object>(base: T, over: Over<T>): T =>
  Object.fromEntries(
    Object.entries({ ...base, ...over }).filter(([, value]) => value !== undefined),
  ) as T;

type AttackOver = Over<Omit<CombatRoll, 'kind'>>;

/** An attack of Aria on the goblin, from the near side, that hit with a blade. */
export const attack = (over: AttackOver = {}, options: Options = {}): GameEvent =>
  event(
    {
      kind: 'combat_roll',
      ...made<Omit<CombatRoll, 'kind'>>(
        {
          rollId: 'roll-1',
          what: 'attack',
          who: aria,
          spec: '1d20+5',
          total: 17,
          target: goblin,
          outcome: 'hit',
          range: 'melee',
        },
        over,
      ),
    },
    options,
  );

type EffectOver = Over<Omit<CombatEffect, 'kind'>>;

/** Damage to the goblin dealt by Aria. */
export const effect = (over: EffectOver = {}, options: Options = {}): GameEvent =>
  event(
    {
      kind: 'combat_effect',
      ...made<Omit<CombatEffect, 'kind'>>(
        { what: 'damage', who: goblin, by: aria, amount: 4 },
        over,
      ),
    },
    options,
  );

export const other = (what: CombatRoll['what'], options: Options = {}): GameEvent =>
  event({ kind: 'combat_roll', rollId: 'other', what, who: aria, spec: '1d20', total: 9 }, options);

export const said = (options: Options = {}): GameEvent =>
  event({ kind: 'message', style: 'ooc', text: 'hola' }, options);

export const marker = (options: Options = {}): GameEvent =>
  event({ kind: 'combat', combatId: 'c', step: 'round', round: 2 }, options);

/** A saving throw of the goblin that it passed. */
export const save = (over: Over<Omit<CombatRoll, 'kind'>> = {}, options: Options = {}): GameEvent =>
  event(
    {
      kind: 'combat_roll',
      ...made<Omit<CombatRoll, 'kind'>>(
        {
          rollId: 'save-1',
          what: 'save',
          who: goblin,
          spec: '1d20+1',
          total: 15,
          against: 13,
          outcome: 'success',
        },
        over,
      ),
    },
    options,
  );

type AreaOver = Over<Omit<CombatArea, 'kind'>>;

/** The cells that Aria's fire covers: a column of two cells, (6, 1) and (6, 2). */
export const areaLine = (over: AreaOver = {}, options: Options = {}): GameEvent =>
  event(
    {
      kind: 'combat_area',
      ...made<Omit<CombatArea, 'kind'>>(
        { who: aria, damageTypeId: 'fire', shape: 'sphere', cells: [66, 126] },
        over,
      ),
    },
    options,
  );
