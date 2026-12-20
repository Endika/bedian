// Generated from src/domain/board/secrets/noticeAlong.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Notice, PerceptionPolicy, SightSituation } from '../../mechanics/PerceptionPolicy.ts';
import type { Senses, VisionPolicy } from '../../mechanics/VisionPolicy.ts';
import type { Cell } from '../edges.ts';
import { footprintCells } from '../footprint.ts';
import {
  type ClueSense,
  type GridMap,
  MAX_DC,
  MAX_ID_LENGTH,
  MIN_DC,
  type Zone,
  type ZoneKind,
} from '../GridMap.ts';
import { type LightLevel, lightLevels } from '../visibility/lightLevels.ts';
import { buildOpacity, SIGHT_SCALE } from '../visibility/opacity.ts';
import { shadowcast } from '../visibility/shadowcast.ts';

/** How a creature perceives, with the bonus it has in each skill (0 for one the map names and it lacks). */
export type Noticer = {
  /** The side of the square of cells it covers. */
  size: number;
  senses: Senses;
  conditions: readonly string[];
  exhaustion: number;
  skillBonuses: ReadonlyMap<string, number>;
};

/** The rules that decide what it notices and how far it sees; with `natural`, what a d20 showed, it is looking on purpose and the score is that of a check instead of a passive one. */
export type NoticeRules = { vision: VisionPolicy; perception: PerceptionPolicy; natural?: number };

/**
 * What a creature made of a zone along its path: its best passive score against the difficulty,
 * and the position on the path (the top left cell of the creature) where it got that score, the
 * first one if several tie. `found` is whether the score meets the difficulty.
 */
export type ZoneNotice = {
  zoneId: string;
  score: number;
  dc: number;
  found: boolean;
  at: Cell;
};

/** `sense` is how the zone is made out and `feet` how far from it that reaches, which a clue says and a zone without one leaves to the rules. */
/** What each sense asks of the policy: sight looks at the light too, the others only at what lies in the way. */
const noticedBy = (
  perception: PerceptionPolicy,
): Record<ClueSense, (s: SightSituation) => Notice | null> => ({
  sight: (situation) => perception.sight(situation),
  sound: (situation) => perception.hearing(situation),
  smell: (situation) => perception.smell(situation),
});

type Candidate = { zone: Zone; dc: number; skillId: string; sense: ClueSense; feet: number };

/** What the map lets through and how lit each of its cells is. */
type Scene = { opacity: ReturnType<typeof buildOpacity>; light: ReturnType<typeof lightLevels> };

/** What a creature standing with a cell of its footprint on `origin` makes of a zone, whatever the position it is in. */
type Reading = { candidate: Candidate; score: number };

/** The kinds of zone that ask for a check: a trigger has none by design, and an area is only where the rest lies. */
const CHECKED_KINDS: readonly ZoneKind[] = ['trap', 'secret'];

/** A zone the database could not keep a mark of (an id or a difficulty that only a hand-written row has) is left out, not allowed to stop a move. */
const isChecked = ({ id, kind, dc }: Zone): boolean =>
  CHECKED_KINDS.includes(kind) &&
  (dc as number) >= MIN_DC &&
  (dc as number) <= MAX_DC &&
  id.length >= 1 &&
  id.length <= MAX_ID_LENGTH;

const indexOf = (map: GridMap, { x, y }: Cell): number => y * map.width + x;

/**
 * The zones a creature notices without trying while it goes along `path`, the cell it leaves
 * from first, with the whole of its footprint at each position. It looks from every cell of its
 * footprint at the cells of a zone that are within reach of it (`perception.noticeFeet`, or the
 * `feet` of the clue the zone carries) or in the same `area` zone as it, by the sense the zone is made
 * out by (sight, unless its clue says another). Each sense asks the policy what it needs: sight a clear
 * line (walls, closed and secret doors and props block it) and the light it perceives there; hearing
 * and smell only fare worse behind them. The best score over the whole path counts. Only a `trap` or
 * a `secret` zone with a difficulty is checked, and a zone that was never seen is left out.
 * Lights that a token carries shine from where the map has that token. The light and the
 * opacity are worked out once, and not at all when no zone is within reach; and what is read from a cell, once however
 * many positions use it.
 */
export function noticeAlong(
  map: GridMap,
  path: readonly Cell[],
  noticer: Noticer,
  rules: NoticeRules,
): ZoneNotice[] {
  const { vision, perception, natural } = rules;
  const candidates = map.zones.filter(isChecked).map(
    (zone): Candidate => ({
      zone,
      dc: zone.dc as number,
      skillId: zone.skillId ?? perception.defaultSkillId,
      sense: zone.clue?.sense ?? 'sight',
      feet: zone.clue?.feet ?? perception.noticeFeet,
    }),
  );
  const senses = noticedBy(perception);
  const areas = map.zones.filter(({ kind }) => kind === 'area').map(({ cells }) => new Set(cells));
  let scene: Scene | undefined;
  const sceneOf = (): Scene => {
    const opacity = buildOpacity(map, SIGHT_SCALE);
    return { opacity, light: lightLevels(map, opacity, map.lights, vision) };
  };

  const read = (origin: Cell): Reading[] => {
    const sharedAreas = areas.filter((cells) => cells.has(indexOf(map, origin)));
    const reachable = candidates.flatMap((candidate) =>
      candidate.zone.cells.flatMap((cell) => {
        const dx = (cell % map.width) - origin.x;
        const dy = Math.floor(cell / map.width) - origin.y;
        const feet = vision.distanceFeet(dx, dy, map.cellFeet);
        const near = feet <= candidate.feet || sharedAreas.some((cells) => cells.has(cell));
        return near ? [{ candidate, cell, feet, cells: Math.max(Math.abs(dx), Math.abs(dy)) }] : [];
      }),
    );
    if (reachable.length === 0) return [];
    scene ??= sceneOf();
    const { opacity, light } = scene;
    const seen = shadowcast(opacity, origin, Math.max(...reachable.map(({ cells }) => cells)));
    const best = new Map<Candidate, number>();
    for (const { candidate, cell, feet } of reachable) {
      const situation: SightSituation = {
        light: vision.perceivedLight(light[cell] as LightLevel, feet, noticer.senses),
        clearLine: seen[cell] === 1,
        conditions: noticer.conditions,
        exhaustion: noticer.exhaustion,
      };
      const notice = senses[candidate.sense](situation);
      if (notice === null) continue;
      const bonus = noticer.skillBonuses.get(candidate.skillId) ?? 0;
      const score =
        natural === undefined
          ? perception.passiveScore(bonus, notice)
          : perception.searchScore(natural, bonus, notice);
      best.set(candidate, Math.max(score, best.get(candidate) ?? score));
    }
    return [...best].map(([candidate, score]) => ({ candidate, score }));
  };

  const readings = new Map<number, Reading[]>();
  const readAt = (origin: Cell): Reading[] => {
    const key = indexOf(map, origin);
    const known = readings.get(key);
    if (known !== undefined) return known;
    const fresh = read(origin);
    readings.set(key, fresh);
    return fresh;
  };

  const best = new Map<string, ZoneNotice>();
  for (const position of path) {
    for (const origin of footprintCells({ ...position, size: noticer.size })) {
      for (const { candidate, score } of readAt(origin)) {
        const { zone, dc } = candidate;
        if (score > (best.get(zone.id)?.score ?? Number.NEGATIVE_INFINITY)) {
          best.set(zone.id, { zoneId: zone.id, score, dc, found: score >= dc, at: position });
        }
      }
    }
  }
  return candidates.flatMap(({ zone }) => best.get(zone.id) ?? []);
}
