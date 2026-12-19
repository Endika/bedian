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
  /** The numbers of the lines that tell it: the attack and what follows it. */
  seqs: readonly number[];
};

type Twinned = { twin?: string };

const twinOf = ({ content }: GameEvent): string | undefined => (content as Twinned).twin;

/**
 * The lines this viewer may read. A line for the game master is read only looking from the master's
 * place, whether or not it has a twin: a table that looks as the party must never draw from it. Looking
 * from the master's place, the group's version of a line that has a twin is left out.
 */
export function readable(events: readonly GameEvent[], truth: boolean): readonly GameEvent[] {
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

/** The lines that follow an attack and are aimed at the same creature by the same one. */
function followersOf(by: Who, target: Who, following: readonly GameEvent[]): readonly GameEvent[] {
  const end = following.findIndex(({ content }) => {
    const effect = content as Partial<CombatEffect>;
    return !sameWho(effect.who, target) || !sameWho(effect.by, by);
  });
  return end === -1 ? following : following.slice(0, end);
}

/** The damage that lines add up to, or null when none says any. */
function damageOf(followers: readonly GameEvent[]): number | null {
  const amounts = followers.flatMap(({ content }) => {
    const { what, amount } = content as Partial<CombatEffect>;
    return what === 'damage' && amount !== undefined ? [amount] : [];
  });
  return amounts.length === 0 ? null : amounts.reduce((sum, amount) => sum + amount, 0);
}

/**
 * The scenes of the attacks among `events`, which are in order of number. `truth` says whether the
 * viewer looks from the game master's place.
 */
export function scenesOf(events: readonly GameEvent[], truth: boolean): readonly Scene[] {
  const lines = readable(events, truth);
  return lines.flatMap(({ content, seq }, index): Scene[] => {
    if (!isAttack(content)) return [];
    const target = content.target ?? null;
    const followers = followersOf(content.who, target, lines.slice(index + 1));
    const verdict = verdictOf(content);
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
        amount: landed ? (damageOf(followers) ?? content.damage?.total ?? null) : null,
        seqs: [seq, ...followers.map((line) => line.seq)],
      },
    ];
  });
}
