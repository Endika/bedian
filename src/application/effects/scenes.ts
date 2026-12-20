import type { CombatArea, CombatEffect, CombatRoll, Signature, Who } from '../gamelog/combatEvents';
import type { GameEvent } from '../gamelog/GameEvent';

export type Verdict = 'hit' | 'crit' | 'miss';

type Told = {
  /** The id of the scene: the roll of an attack, or the kind and the number of the first line of any other. */
  id: string;
  /** Whether it is told from the game master's own lines, which name creatures the group does not see. */
  truth: boolean;
  /** The numbers of the lines that tell it: the chat shows each of them once the scene has landed. */
  seqs: readonly number[];
};

/** One attack as the person who looks may tell it: who strikes, whom, with what range, and how it went. */
export type AttackScene = Told & {
  kind: 'attack';
  by: Who;
  target: Who;
  range: 'melee' | 'ranged';
  /** The type of its damage, when the line tells it: a miss does so only when the line names the type itself. */
  damageTypeId: string | undefined;
  /** Null when the line does not say: a copy or a creature that is not seen. */
  verdict: Verdict | null;
  /** What the blow took off, only for a hit. */
  amount: number | null;
};

/** What one creature that is seen lost to an area, or null when the line does not say. */
export type Hit = { who: Signature; amount: number | null };

/**
 * One blow that reaches several creatures: the lines of an area, or damage of one type by one creature to two creatures
 * or more that are seen.
 */
export type AreaScene = Told & {
  kind: 'area';
  by: Who;
  damageTypeId: string | undefined;
  /** The cells the viewer is told the area covers, by number, or null when no line says: then it is inferred from the damage. */
  cells: readonly number[] | null;
  /** Only the creatures the viewer is told of: a creature that is not seen is not here, nor is it counted. */
  hits: readonly Hit[];
};

export type HealScene = Told & { kind: 'heal'; who: Signature; amount: number | null };

/** A saving throw that was passed. */
export type ShieldScene = Told & { kind: 'shield'; who: Signature };

/** A creature that goes down, falls dying or dies. */
export type FallScene = Told & { kind: 'fall'; who: Signature };

export type Scene = AttackScene | AreaScene | HealScene | ShieldScene | FallScene;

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
 * The blow of an area that starts at `start`: damage by one creature, of one type, one line for each creature,
 * with the saving throws and the falls between the lines. Another type, another creature that deals it or a
 * creature that is hit again starts another blow. It holds only the creatures the lines name, so a line that
 * names nobody adds nothing, not even to the count; with fewer than two creatures there is no area.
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
 * What names a line of the blow of an area, so that the same thing told twice is told of another blow: a saving throw
 * by who rolls it and a damage by who takes it and of what type. Null for a line that is not of the blow, which is
 * one that is not a saving throw or something that the creature of the area did.
 */
function markOf(content: GameEvent['content'], by: Who, at: number): string | null {
  if (isSave(content)) return content.who === null ? `line:${at}` : `save:${content.who.tokenId}`;
  if (content.kind !== 'combat_effect' || !sameWho(content.by ?? null, by)) return null;
  return content.what === 'damage' && content.who !== null
    ? `${content.who.tokenId}:${content.damageTypeId}`
    : `line:${at}`;
}

/** The creature in the hits with what it lost added to what it had lost, which is not known if either is not. */
function addHit(hits: Hit[], who: Signature, amount: number | undefined): void {
  const hit = hits.find((one) => one.who.tokenId === who.tokenId);
  if (hit === undefined) hits.push({ who, amount: amount ?? null });
  else hit.amount = hit.amount === null || amount === undefined ? null : hit.amount + amount;
}

/**
 * The blow of the area that a line of its cells starts, with the lines that follow from the same creature: saving
 * throws and what each creature came to. Damage of several types to a creature is one hit; another saving throw of
 * the same creature, or the same type of damage to it, belongs to another blow.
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

/** The scene of an attack and the lines that follow it, and how many follow. */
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

/** The scenes that one creature's own line tells: a saving throw passed, a heal, a fall. */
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

/**
 * The scenes of the fights among `events`, which are in order of number: attacks, areas, saving throws that are passed,
 * heals and falls, each one with the lines the chat must hold back until it lands. `truth` says whether the
 * viewer looks from the game master's place.
 */
export function scenesOf(events: readonly GameEvent[], truth: boolean): readonly Scene[] {
  const lines = readable(events, truth);
  // The first line that no attack or area has taken for its own.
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

/** The creatures a scene takes hit points from, as the person who looks is told of them. */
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
