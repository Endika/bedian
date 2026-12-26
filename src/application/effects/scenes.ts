import type { CombatArea, CombatEffect, CombatRoll, Signature, Who } from '../gamelog/combatEvents';
import type { GameEvent } from '../gamelog/GameEvent';

export type Verdict = 'hit' | 'crit' | 'miss';

type Told = {
  /** The attack's roll, else kind and first line number. */
  id: string;
  /** Told from the game master's lines, which name creatures the group does not see. */
  truth: boolean;
  /** Line numbers the chat shows once the scene has landed. */
  seqs: readonly number[];
};

export type AttackScene = Told & {
  kind: 'attack';
  by: Who;
  target: Who;
  range: 'melee' | 'ranged';
  /** A miss has it only when the line names it. */
  damageTypeId: string | undefined;
  /** Null when the line does not say: a copy or unseen creature. */
  verdict: Verdict | null;
  /** Only for a hit. */
  amount: number | null;
};

/** `amount` null when the line does not say. */
export type Hit = { who: Signature; amount: number | null };

/** Area lines, or one creature's damage of one type to two or more seen creatures. */
export type AreaScene = Told & {
  kind: 'area';
  by: Who;
  damageTypeId: string | undefined;
  /** By number; null when no line says, so it is inferred from damage. */
  cells: readonly number[] | null;
  /** Unseen creatures are neither listed nor counted. */
  hits: readonly Hit[];
};

export type HealScene = Told & { kind: 'heal'; who: Signature; amount: number | null };

export type ShieldScene = Told & { kind: 'shield'; who: Signature };

export type FallScene = Told & { kind: 'fall'; who: Signature };

export type Scene = AttackScene | AreaScene | HealScene | ShieldScene | FallScene;

type Twinned = { twin?: string };

const twinOf = ({ content }: GameEvent): string | undefined => (content as Twinned).twin;

/**
 * Game master lines only from the master view, twin or not: a party view must never draw from them.
 * There, the group twin is left out.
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

function followersOf(by: Who, target: Who, following: readonly GameEvent[]): readonly GameEvent[] {
  const end = following.findIndex(({ content }) => {
    const effect = content as Partial<CombatEffect>;
    return !sameWho(effect.who, target) || !sameWho(effect.by, by);
  });
  return end === -1 ? following : following.slice(0, end);
}

function damageOf(followers: readonly GameEvent[]): number | null {
  const amounts = followers.flatMap(({ content }) => {
    const { what, amount } = content as Partial<CombatEffect>;
    return what === 'damage' && amount !== undefined ? [amount] : [];
  });
  return amounts.length === 0 ? null : amounts.reduce((sum, amount) => sum + amount, 0);
}

type Run = {
  end: number;
  by: Who;
  damageTypeId: string | undefined;
  cells: readonly number[] | null;
  hits: Hit[];
};

const isSave = (content: GameEvent['content']): content is CombatRoll =>
  (content as Partial<CombatRoll>).what === 'save';

const isDamage = (content: GameEvent['content']): content is CombatEffect =>
  (content as Partial<CombatEffect>).what === 'damage';

/**
 * One type, one dealer, one line per creature; another of either, or a repeat hit, starts a new
 * blow. Unnamed creatures are not counted; fewer than two is no area.
 */
function runFrom(lines: readonly GameEvent[], start: number): Run | null {
  const hits: Hit[] = [];
  let first: CombatEffect | undefined;
  const damaged: number[] = [];
  for (let at = start; at < lines.length; at += 1) {
    const { content } = lines[at] as GameEvent;
    if (isSave(content)) continue;
    if (content.kind !== 'combat_effect') break;
    if (
      first === undefined
        ? content.what !== 'damage'
        : !sameWho(content.by ?? null, first.by ?? null)
    )
      break;
    if (content.what !== 'damage') continue;
    if (first !== undefined && content.damageTypeId !== first.damageTypeId) break;
    first ??= content;
    const { who, amount } = content;
    if (who !== null) {
      if (hits.some((hit) => hit.who.tokenId === who.tokenId)) break;
      hits.push({ who, amount: amount ?? null });
    }
    damaged.push(at);
  }
  if (hits.length < 2) return null;
  const { by, damageTypeId } = first as CombatEffect;
  return {
    end: Math.max(...damaged),
    by: by ?? null,
    damageTypeId,
    cells: null,
    hits,
  };
}

const isArea = (content: GameEvent['content']): content is CombatArea =>
  content.kind === 'combat_area';

/**
 * Marks who saved, or who took which type, so a repeat starts a new blow. Null when not of the
 * blow.
 */
function markOf(content: GameEvent['content'], by: Who, at: number): string | null {
  if (isSave(content)) return content.who === null ? `line:${at}` : `save:${content.who.tokenId}`;
  if (content.kind !== 'combat_effect' || !sameWho(content.by ?? null, by)) return null;
  return content.what === 'damage' && content.who !== null
    ? `${content.who.tokenId}:${content.damageTypeId}`
    : `line:${at}`;
}

function addHit(hits: Hit[], who: Signature, amount: number | undefined): void {
  const hit = hits.find((one) => one.who.tokenId === who.tokenId);
  if (hit === undefined) hits.push({ who, amount: amount ?? null });
  else hit.amount = hit.amount === null || amount === undefined ? null : hit.amount + amount;
}

/**
 * Several damage types on one creature are one hit; a repeated save or type starts another blow.
 */
function runOfArea(lines: readonly GameEvent[], start: number): Run {
  const { who: by, damageTypeId, cells } = (lines[start] as GameEvent).content as CombatArea;
  const hits: Hit[] = [];
  const counted = new Set<string>();
  let type = damageTypeId;
  let end = start;
  for (let at = start + 1; at < lines.length; at += 1) {
    const { content } = lines[at] as GameEvent;
    const mark = markOf(content, by, at);
    if (mark === null || counted.has(mark)) break;
    counted.add(mark);
    end = at;
    if (isDamage(content)) {
      type ??= content.damageTypeId;
      if (content.who !== null) addHit(hits, content.who, content.amount);
    }
  }
  return { end, by, damageTypeId: type, cells: cells.length > 0 ? cells : null, hits };
}

const seqsOf = (lines: readonly GameEvent[]): number[] => lines.map(({ seq }) => seq);

function attackAt(lines: readonly GameEvent[], index: number, truth: boolean): AttackScene | null {
  const { content, seq } = lines[index] as GameEvent;
  if (!isAttack(content)) return null;
  const target = content.target ?? null;
  const followers = followersOf(content.who, target, lines.slice(index + 1));
  const verdict = verdictOf(content);
  const landed = verdict === 'hit' || verdict === 'crit';
  return {
    kind: 'attack',
    id: content.rollId,
    truth,
    by: content.who,
    target,
    range: content.range ?? 'melee',
    damageTypeId: content.damageTypeId ?? content.damage?.damageTypeId,
    verdict,
    amount: landed ? (damageOf(followers) ?? content.damage?.total ?? null) : null,
    seqs: [seq, ...seqsOf(followers)],
  };
}

const FALLS: ReadonlySet<string | undefined> = new Set(['down', 'dying', 'dead']);

function singleAt({ content, seq }: GameEvent, truth: boolean): Scene[] {
  const base = { truth, seqs: [seq] };
  if (isSave(content)) {
    return content.outcome === 'success' && content.who !== null
      ? [{ ...base, kind: 'shield', id: `shield:${seq}`, who: content.who }]
      : [];
  }
  const { what, who, amount } = content as Partial<CombatEffect>;
  if (!who) return [];
  if (what === 'heal') {
    return [{ ...base, kind: 'heal', id: `heal:${seq}`, who, amount: amount ?? null }];
  }
  return FALLS.has(what) ? [{ ...base, kind: 'fall', id: `fall:${seq}`, who }] : [];
}

/** `events` in number order. `truth`: viewed from the game master's side. */
export function scenesOf(events: readonly GameEvent[], truth: boolean): readonly Scene[] {
  const lines = readable(events, truth);
  let free = 0;
  return lines.flatMap((line, index): Scene[] => {
    const attack = attackAt(lines, index, truth);
    if (attack !== null) {
      free = index + attack.seqs.length;
      return [attack];
    }
    const run =
      index < free ? null : isArea(line.content) ? runOfArea(lines, index) : runFrom(lines, index);
    if (run === null) return singleAt(line, truth);
    free = run.end + 1;
    const { end, ...area } = run;
    return [
      {
        ...area,
        kind: 'area',
        id: `area:${line.seq}`,
        truth,
        seqs: seqsOf(lines.slice(index, end + 1)),
      },
      ...singleAt(line, truth),
    ];
  });
}

export function struckIn(scene: Scene): readonly string[] {
  switch (scene.kind) {
    case 'attack':
      return scene.target !== null && (scene.verdict === 'hit' || scene.verdict === 'crit')
        ? [scene.target.tokenId]
        : [];
    case 'area':
      return scene.hits.map(({ who }) => who.tokenId);
    default:
      return [];
  }
}
