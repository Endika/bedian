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

/** A skill missing from `skillBonuses` has bonus 0. */
export type Noticer = {
  size: number;
  senses: Senses;
  conditions: readonly string[];
  exhaustion: number;
  skillBonuses: ReadonlyMap<string, number>;
};

/** With `natural` (the d20 roll) it is looking on purpose: a check instead of a passive score. */
export type NoticeRules = { vision: VisionPolicy; perception: PerceptionPolicy; natural?: number };

/** The best score along the path; `at` is the first position (top left cell) that got it. */
export type ZoneNotice = {
  zoneId: string;
  score: number;
  dc: number;
  found: boolean;
  at: Cell;
};

/** Only sight looks at the light; hearing and smell only at what lies in the way. */
const noticedBy = (
  perception: PerceptionPolicy,
): Record<ClueSense, (s: SightSituation) => Notice | null> => ({
  sight: (situation) => perception.sight(situation),
  sound: (situation) => perception.hearing(situation),
  smell: (situation) => perception.smell(situation),
});

type Candidate = { zone: Zone; dc: number; skillId: string; sense: ClueSense; feet: number };

type Scene = { opacity: ReturnType<typeof buildOpacity>; light: ReturnType<typeof lightLevels> };

type Reading = { candidate: Candidate; score: number };

const CHECKED_KINDS: readonly ZoneKind[] = ['trap', 'secret'];

/**
 * A zone whose id or DC the database cannot keep a mark of (only hand-written rows) is left out
 * rather than allowed to stop a move.
 */
const isChecked = ({ id, kind, dc }: Zone): boolean =>
  CHECKED_KINDS.includes(kind) &&
  (dc as number) >= MIN_DC &&
  (dc as number) <= MAX_DC &&
  id.length >= 1 &&
  id.length <= MAX_ID_LENGTH;

const indexOf = (map: GridMap, { x, y }: Cell): number => y * map.width + x;

/**
 * `path` starts with the cell it leaves from. It looks from every footprint cell at zone cells
 * within reach (the clue's `feet`, else `perception.noticeFeet`) or in the same `area`, by the
 * clue's sense (default sight). Walls, closed and secret doors and props block sight; hearing and
 * smell only fare worse behind them. The best score over the path counts. Token lights shine from
 * where the map has the token.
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
