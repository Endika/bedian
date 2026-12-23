import type { AttackScene } from '../scenes';
import type { AttackPlan, Flight, Frame, Options, Placed, Weapon } from './Plan';
import { cellOf, centre, clearBetween, covered, degrees, distance, found } from './sight';
import { kindOf, wordsOf } from './telling';
import { timingOf, travelMs } from './timing';

const MISS_RUN = 1.2;

function weaponOf(range: AttackScene['range'], damageTypeId: string | undefined): Weapon {
  if (range === 'ranged') {
    if (damageTypeId === undefined || damageTypeId === 'piercing') return 'arrow';
    return damageTypeId === 'slashing' || damageTypeId === 'bludgeoning' ? 'thrown' : 'bolt';
  }
  if (damageTypeId === 'piercing') return 'thrust';
  return damageTypeId === 'bludgeoning' ? 'bash' : 'slash';
}

/**
 * How far from its target, and to which side (a negative distance), a miss goes by: the same in
 * every screen, from the last digit of the roll.
 */
function missOf(rollId: string): number {
  const digit = Number.parseInt(/[0-9a-f]$/i.exec(rollId)?.[0] ?? '0', 16);
  const away = 0.45 + Math.floor(digit / 2) * 0.03;
  return digit % 2 === 0 ? away : -away;
}

function flightOf(
  scene: AttackScene,
  frame: Frame,
  { calm, short }: Options,
  [a, b]: readonly [Placed, Placed],
): { flight: Flight | null; travel: number } {
  const from = centre(a);
  const to = centre(b);
  const cells = distance(from, to);
  const travel = travelMs(scene.range === 'melee', cells, short);
  if (cells === 0 || !clearBetween(frame, a, b)) return { flight: null, travel };
  if (calm || scene.verdict !== 'miss') {
    const ms = calm ? 0 : travel;
    return {
      flight: { from, to, ms, angle: degrees(from, to), length: cells, exits: false },
      travel,
    };
  }
  const ux = (to.x - from.x) / cells;
  const uy = (to.y - from.y) / cells;
  const aside = missOf(scene.id);
  const aim = { x: to.x - uy * aside, y: to.y + ux * aside };
  const behind = { x: Math.round(cellOf(b).x + ux), y: Math.round(cellOf(b).y + uy) };
  const exits = scene.range === 'ranged' && !covered(frame, behind);
  const end = exits ? { x: aim.x + ux * MISS_RUN, y: aim.y + uy * MISS_RUN } : aim;
  const run = distance(from, end);
  const flight = {
    from,
    to: end,
    ms: Math.round((travel * run) / cells),
    angle: degrees(from, end),
    length: run,
    exits,
  };
  return { flight, travel };
}

export function planAttack(scene: AttackScene, frame: Frame, options: Options): AttackPlan | null {
  const attacker = found(frame, scene.by);
  const struck = found(frame, scene.target);
  if (attacker === null && struck === null) return null;
  const { flight, travel } =
    attacker !== null && struck !== null
      ? flightOf(scene, frame, options, [attacker, struck])
      : { flight: null, travel: 0 };
  const verdict = struck === null ? null : scene.verdict;
  const amount = verdict === 'hit' || verdict === 'crit' ? scene.amount : null;
  return {
    ...timingOf(options, travel),
    ...kindOf(scene.damageTypeId),
    kind: 'attack',
    weapon: weaponOf(scene.range, scene.damageTypeId),
    origin: attacker === null ? null : centre(attacker),
    flight,
    target: struck === null ? null : centre(struck),
    verdict,
    amount,
    words: wordsOf(verdict, amount),
  };
}
