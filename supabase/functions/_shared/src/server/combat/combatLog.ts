// Generated from src/server/combat/combatLog.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AreaShape } from '../../domain/board/areaCells.ts';
import { type BoardToken, isShownToPlayers, shownFace } from '../../domain/board/BoardToken.ts';
import { RELENTLESS_ENDURANCE } from '../../domain/character/ClassFeatures.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { Hurt } from './damage.ts';
import type { CombatEvent } from './ports.ts';

/** Who a line names: the token and its name as the viewer is told it, or null for a creature the viewer cannot see. */
export type Signature = { token_id: string; name: string } | null;

/** What one of the two readers of the record is told of the tokens: the game master the truth, the group what it sees. */
type View = {
  /** Whether it is the game master's, which is told the truth. */
  truth: boolean;
  sees(token: BoardToken): boolean;
  nameOf(token: BoardToken): string;
};

const MAX_NAME = 80;

const clip = (name: string): string => Array.from(name).slice(0, MAX_NAME).join('');

const GM_VIEW: View = { truth: true, sees: () => true, nameOf: (token) => clip(token.label) };

const GROUP_VIEW: View = {
  truth: false,
  sees: isShownToPlayers,
  nameOf: (token) => clip(shownFace(token).label),
};

/** The first of the tokens the viewer sees, as a line names it, or null when it sees none. */
function whoIn(view: View, tokens: readonly BoardToken[]): Signature {
  const first = tokens.find(view.sees);
  return first ? { token_id: first.id, name: view.nameOf(first) } : null;
}

/** How many of the tokens the viewer sees, which is how big a group of identical creatures looks to it. */
const countIn = (view: View, tokens: readonly BoardToken[]): number =>
  tokens.filter(view.sees).length;

/** The name of the first of the tokens that the group sees, or null when it sees none. */
export const groupNameOf = (tokens: readonly BoardToken[]): string | null =>
  whoIn(GROUP_VIEW, tokens)?.name ?? null;

/** Whether the group is shown any of the tokens. */
export const groupSees = (tokens: readonly BoardToken[]): boolean => tokens.some(isShownToPlayers);

type Body = Readonly<Record<string, unknown>>;

/**
 * The lines of the record for something that happened to `involved`: one for everybody when the game
 * master and the group are told the same, two tied by a `twin` when they differ, and only the game
 * master's when the group sees none of those involved.
 */
async function lines(
  actor: EventActor,
  kind: CombatEvent['kind'],
  involved: readonly BoardToken[],
  make: (view: View) => Body,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  const truth = make(GM_VIEW);
  if (!groupSees(involved)) {
    return [{ actor, kind, visibility: 'gm', body: truth }];
  }
  const told = make(GROUP_VIEW);
  if (JSON.stringify(truth) === JSON.stringify(told)) {
    return [{ actor, kind, visibility: 'all', body: truth }];
  }
  const twin = await nextId();
  return [
    { actor, kind, visibility: 'gm', body: { ...truth, twin } },
    { actor, kind, visibility: 'all', body: { ...told, twin } },
  ];
}

/** The start of the combat, the start of a round or the end of the combat. */
export function markerLines(
  actor: EventActor,
  marker: {
    combatId: string;
    step: 'start' | 'round' | 'end';
    round: number;
    reason?: 'gm' | 'no_foes';
  },
): CombatEvent[] {
  const { combatId, step, round, reason } = marker;
  return [
    {
      actor,
      kind: 'combat',
      visibility: 'all',
      body: { combat_id: combatId, step, round, ...(reason === undefined ? {} : { reason }) },
    },
  ];
}

/** The turn of a slot: its first creature, and how many of the group the viewer sees when there are several. */
export function turnLines(
  actor: EventActor,
  combatId: string,
  round: number,
  slot: readonly BoardToken[],
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  return lines(
    actor,
    'combat',
    slot,
    (view) => {
      const count = countIn(view, slot);
      return {
        combat_id: combatId,
        step: 'turn',
        round,
        who: whoIn(view, slot),
        ...(count > 1 ? { group: count } : {}),
      };
    },
    nextId,
  );
}

export type RollFacts = { id: string; spec: string; total: number; natural: number };

/** The initiative roll of a creature, or of a group of identical ones. */
export function initiativeLines(
  actor: EventActor,
  roll: RollFacts,
  group: readonly BoardToken[],
  surprised: boolean,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  return lines(
    actor,
    'combat_roll',
    group,
    (view) => {
      const count = countIn(view, group);
      return {
        roll_id: roll.id,
        what: 'initiative',
        who: whoIn(view, group),
        spec: roll.spec,
        total: roll.total,
        natural: roll.natural,
        ...(surprised ? { surprised: true } : {}),
        ...(count > 1 ? { group: count } : {}),
      };
    },
    nextId,
  );
}

/** The death saving throw of a character at the start of its turn. */
export function deathSaveLines(
  actor: EventActor,
  roll: RollFacts,
  token: BoardToken,
  outcome: 'success' | 'failure',
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  return lines(
    actor,
    'combat_roll',
    [token],
    (view) => ({
      roll_id: roll.id,
      what: 'death_save',
      who: whoIn(view, [token]),
      spec: roll.spec,
      total: roll.total,
      natural: roll.natural,
      outcome,
    }),
    nextId,
  );
}

export type Effect =
  | { what: 'damage'; amount: number; damageTypeId: string | null }
  | { what: 'heal'; amount: number }
  | { what: 'down' | 'dying' | 'stable' | 'dead' }
  | { what: 'condition_on' | 'condition_off'; conditionId: string }
  | { what: 'action'; actionId?: string };

/**
 * What happened to a creature: it takes damage or recovers, falls, is stable or dead, or gains or loses a condition.
 * `by` is who did it when someone did, and the group is told of them only if it sees them.
 */
export function effectLines(
  actor: EventActor,
  effect: Effect,
  token: BoardToken,
  by: BoardToken | null,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  const { what } = effect;
  return lines(
    actor,
    'combat_effect',
    by === null ? [token] : [token, by],
    (view) => ({
      what,
      who: whoIn(view, [token]),
      ...(by === null ? {} : { by: whoIn(view, [by]) }),
      ...('amount' in effect ? { amount: effect.amount } : {}),
      ...('damageTypeId' in effect && effect.damageTypeId !== null
        ? { damage_type_id: effect.damageTypeId }
        : {}),
      ...('conditionId' in effect ? { condition_id: effect.conditionId } : {}),
      ...('actionId' in effect ? { action_id: effect.actionId } : {}),
    }),
    nextId,
  );
}

/** How a creature is left by the damage it took: what it falls to, and whether it faints or endures. */
export async function fallLines(
  actor: EventActor,
  { fell, fainted, endured }: Pick<Hurt, 'fell' | 'fainted' | 'endured'>,
  token: BoardToken,
  by: BoardToken | null,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  if (endured) {
    const effect = { what: 'action', actionId: RELENTLESS_ENDURANCE } as const;
    return effectLines(actor, effect, token, null, nextId);
  }
  const events = fell ? await effectLines(actor, { what: fell }, token, by, nextId) : [];
  if (!fainted) return events;
  const unconscious = { what: 'condition_on', conditionId: 'unconscious' } as const;
  return [...events, ...(await effectLines(actor, unconscious, token, by, nextId))];
}

export type AttackFacts = {
  roll: RollFacts;
  /** The name of the attack, which a creature the group cannot tell for what it is must not give away. */
  label: string;
  range: 'melee' | 'ranged';
  /** The armour class it was rolled against, when it is known. */
  against: number | null;
  /** The result, when the attack could be judged: a creature with no armour class or a copy of one cannot. */
  outcome: 'hit' | 'miss' | 'crit' | null;
  damage: { roll: RollFacts; damageTypeId: string } | null;
  /** The type of the damage of the attack, which a miss has too, or null for an attack that does none. */
  damageTypeId: string | null;
  /** Whether the group is told the result, which it is not of a copy: a hit that does nothing would tell it. */
  groupKnowsResult: boolean;
};

/**
 * An attack: the roll to hit and the roll for damage, as one line. The game master is told the whole of it. The group
 * is told who attacks and whom if it sees them, the name of the attack only of a creature that is what it looks, the
 * armour class only of one of the party, and the result only of a creature it sees.
 */
export function attackLines(
  actor: EventActor,
  facts: AttackFacts,
  attacker: BoardToken,
  target: BoardToken,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  return lines(
    actor,
    'combat_roll',
    [attacker, target],
    (view) => {
      const seesTarget = view.sees(target);
      const told = view.truth || (seesTarget && facts.groupKnowsResult);
      const knowsName = view.truth || (view.sees(attacker) && attacker.cover === null);
      const knowsArmour = view.truth || (seesTarget && target.side === 'party');
      return {
        roll_id: facts.roll.id,
        what: 'attack',
        who: whoIn(view, [attacker]),
        spec: facts.roll.spec,
        total: facts.roll.total,
        natural: facts.roll.natural,
        ...(knowsName ? { label: facts.label } : {}),
        ...(knowsName && facts.damageTypeId !== null ? { damage_type_id: facts.damageTypeId } : {}),
        target: whoIn(view, [target]),
        ...(knowsArmour && facts.against !== null ? { against: facts.against } : {}),
        ...(told && facts.outcome !== null ? { outcome: facts.outcome } : {}),
        range: facts.range,
        ...(told && facts.damage !== null
          ? {
              damage: {
                roll_id: facts.damage.roll.id,
                spec: facts.damage.roll.spec,
                total: facts.damage.roll.total,
                damage_type_id: facts.damage.damageTypeId,
              },
            }
          : {}),
      };
    },
    nextId,
  );
}

export type AreaFacts = {
  shape: AreaShape;
  /** The type of the damage the area deals, when it deals any. */
  damageTypeId: string | null;
  /** Every cell it covers, by number. */
  cells: readonly number[];
  /** The numbers of the cells that the group sees now. */
  seen: ReadonlySet<number>;
};

/**
 * The area of an effect, as a line of its own. The game master is told every cell. The group is told only those it
 * sees now, and who casts it as far as it sees them; of an area it sees no cell of there is no line for the group,
 * and no line tells anything of what lies in the cells it does not see.
 */
export async function areaLines(
  actor: EventActor,
  facts: AreaFacts,
  caster: BoardToken,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  const make = (view: View, cells: readonly number[]): Body => ({
    who: whoIn(view, [caster]),
    ...(facts.damageTypeId === null ? {} : { damage_type_id: facts.damageTypeId }),
    shape: facts.shape,
    cells,
  });
  const truth = make(GM_VIEW, facts.cells);
  const seen = facts.cells.filter((cell) => facts.seen.has(cell));
  if (seen.length === 0) return [{ actor, kind: 'combat_area', visibility: 'gm', body: truth }];
  const told = make(GROUP_VIEW, seen);
  if (JSON.stringify(truth) === JSON.stringify(told)) {
    return [{ actor, kind: 'combat_area', visibility: 'all', body: truth }];
  }
  const twin = await nextId();
  return [
    { actor, kind: 'combat_area', visibility: 'gm', body: { ...truth, twin } },
    { actor, kind: 'combat_area', visibility: 'all', body: { ...told, twin } },
  ];
}

export type SaveFacts = {
  roll: RollFacts;
  /** The name of the effect, which a creature the group cannot tell for what it is must not give away. */
  label: string;
  dc: number;
  outcome: 'success' | 'failure';
};

/** A saving throw of `saver` against an effect of `source`, or of nobody for a trap: told to the group as far as it sees them. */
export function saveLines(
  actor: EventActor,
  facts: SaveFacts,
  saver: BoardToken,
  source: BoardToken | null,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  return lines(
    actor,
    'combat_roll',
    source === null ? [saver] : [saver, source],
    (view) => ({
      roll_id: facts.roll.id,
      what: 'save',
      who: whoIn(view, [saver]),
      spec: facts.roll.spec,
      total: facts.roll.total,
      natural: facts.roll.natural,
      ...(view.truth || source === null || (view.sees(source) && source.cover === null)
        ? { label: facts.label }
        : {}),
      against: facts.dc,
      outcome: facts.outcome,
    }),
    nextId,
  );
}

/**
 * A roll a creature makes outside the rules of attacks and saves, such as a check. The game master is told what it
 * was for; the group only when it sees the creature and the creature is what it looks, and never when `secret`, which
 * leaves a line for the game master alone.
 */
export function checkLines(
  actor: EventActor,
  facts: { roll: RollFacts; label: string; secret: boolean },
  creature: BoardToken,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  return lines(
    actor,
    'combat_roll',
    [creature].filter(() => !facts.secret),
    (view) => ({
      roll_id: facts.roll.id,
      what: 'check',
      who: whoIn(view, [creature]),
      spec: facts.roll.spec,
      total: facts.roll.total,
      natural: facts.roll.natural,
      ...(view.truth || (view.sees(creature) && creature.cover === null)
        ? { label: facts.label }
        : {}),
    }),
    nextId,
  );
}
