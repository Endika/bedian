import type { CombatEffect, CombatRoll, Who } from '../gamelog/combatEvents';
import type { GameEvent } from '../gamelog/GameEvent';

export type Verdict = 'hit' | 'crit' | 'miss';

/** One attack as the person who looks may tell it: who strikes, whom, with what range, and how it went. */
export type Scene = {
  /** The roll of the attack, which no other scene shares. */
  id: string;
  /** Whether it is told from the game master's own lines, which name creatures the group does not see. */
  truth: boolean;
  by: Who;
  target: Who;
  range: 'melee' | 'ranged';
  /** Only a blow that landed tells the type of its damage. */
  damageTypeId: string | undefined;
  /** Null when the line does not say: a copy or a creature that is not seen. */
  verdict: Verdict | null;
  /** What the blow took off, only for a hit. */
  amount: number | null;
};

type Twinned = { twin?: string };

const twinOf = ({ content }: GameEvent): string | undefined => (content as Twinned).twin;

/**
 * The lines this viewer may read. A line for the game master is read only looking from the master's
 * place, whether or not it has a twin: a table that looks as the party must never draw from it. Looking
 * from the master's place, the group's version of a line that has a twin is left out.
 */
function readable(events: readonly GameEvent[], truth: boolean): readonly GameEvent[] {
  const mastered = new Set(events.filter((event) => event.visibility === 'gm').map(twinOf));
  return events.filter((event) => {
    if (event.visibility === 'gm') return truth;
    const twin = twinOf(event);
    return !(truth && twin !== undefined && mastered.has(twin));
  });
}

const sameWho = (a: Who | undefined, b: Who): boolean => {
  if (a === undefined || a === null || b === null) return a === b;
  return a.tokenId === b.tokenId;
};

const isAttack = (content: GameEvent['content']): content is CombatRoll =>
  (content as Partial<CombatRoll>).what === 'attack';

const verdictOf = (roll: CombatRoll): Verdict | null =>
  roll.outcome === 'hit' || roll.outcome === 'crit' || roll.outcome === 'miss'
    ? roll.outcome
    : null;

/** The damage the lines that follow an attack, aimed at the same creature by the same one, add up to. */
function damageAfter(by: Who, target: Who, following: readonly GameEvent[]): number | null {
  let total: number | null = null;
  for (const { content } of following) {
    const effect = content as Partial<CombatEffect>;
    if (!sameWho(effect.who, target) || !sameWho(effect.by, by)) break;
    if (effect.what === 'damage' && effect.amount !== undefined) {
      total = (total ?? 0) + effect.amount;
    }
  }
  return total;
}

/**
 * The scenes of the attacks among `events`, which are in order of number. `truth` says whether the
 * viewer looks from the game master's place.
 */
export function scenesOf(events: readonly GameEvent[], truth: boolean): readonly Scene[] {
  const lines = readable(events, truth);
  return lines.flatMap(({ content }, index): Scene[] => {
    if (!isAttack(content)) return [];
    const verdict = verdictOf(content);
    const target = content.target ?? null;
    const landed = verdict === 'hit' || verdict === 'crit';
    return [
      {
        id: content.rollId,
        truth,
        by: content.who,
        target,
        range: content.range ?? 'melee',
        damageTypeId: content.damage?.damageTypeId,
        verdict,
        amount: landed
          ? (damageAfter(content.who, target, lines.slice(index + 1)) ??
            content.damage?.total ??
            null)
          : null,
      },
    ];
  });
}
