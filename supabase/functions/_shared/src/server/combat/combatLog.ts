// Generated from src/server/combat/combatLog.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, shownFace } from '../../domain/board/BoardToken.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { CombatEvent } from './ports.ts';

/** Who a line names: the token and its name as the viewer is told it, or null for a creature the viewer cannot see. */
export type Signature = { token_id: string; name: string } | null;

/** What one of the two readers of the record is told of the tokens: the game master the truth, the group what it sees. */
type View = {
  sees(token: BoardToken): boolean;
  nameOf(token: BoardToken): string;
};

const MAX_NAME = 80;

const clip = (name: string): string => Array.from(name).slice(0, MAX_NAME).join('');

const GM_VIEW: View = { sees: () => true, nameOf: (token) => clip(token.label) };

const GROUP_VIEW: View = {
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
 * master's when the group sees none of those involved. What nobody is involved in is the same for all.
 */
async function lines(
  actor: EventActor,
  kind: CombatEvent['kind'],
  involved: readonly BoardToken[],
  make: (view: View) => Body,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  const truth = make(GM_VIEW);
  if (involved.length > 0 && !groupSees(involved)) {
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

/** What came of a character's life: it recovers hit points, is stable, or is dead. */
export function lifeLines(
  actor: EventActor,
  effect: { what: 'heal'; amount: number } | { what: 'stable' | 'dead' },
  token: BoardToken,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  return lines(
    actor,
    'combat_effect',
    [token],
    (view) => ({
      what: effect.what,
      who: whoIn(view, [token]),
      ...('amount' in effect ? { amount: effect.amount } : {}),
    }),
    nextId,
  );
}
