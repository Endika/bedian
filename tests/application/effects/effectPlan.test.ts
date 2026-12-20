import { describe, expect, test } from 'vitest';
import type { FogShade } from '../../../src/application/board/table/fogShade';
import {
  type Frame,
  type Placed,
  type Plan,
  planScene,
} from '../../../src/application/effects/effectPlan';
import type { Scene } from '../../../src/application/effects/scenes';
import { aria, goblin, orc } from './lines';

const scene = (over: Partial<Scene> = {}): Scene => ({
  id: 'roll-0',
  truth: false,
  by: aria,
  target: goblin,
  range: 'ranged',
  damageTypeId: undefined,
  verdict: 'hit',
  amount: 7,
  seqs: [1, 2],
  ...over,
});

const token = (id: string, x: number, y: number, size = 1): Placed => ({ id, x, y, size });

const ARIA = token('aria', 1, 1);
const GOBLIN = token('goblin', 6, 1);

const frame = (over: Partial<Frame> = {}): Frame => ({
  tokens: [ARIA, GOBLIN],
  fog: null,
  whole: false,
  ...over,
});

/** A fog over a map of `width` by `height` cells where each listed cell has the given alpha and the rest is clear. */
const fogOf = (alphas: Record<string, number>, width = 12, height = 8): FogShade => ({
  width,
  height,
  alpha: Uint8ClampedArray.from(
    { length: width * height },
    (_, index) => alphas[`${index % width},${Math.floor(index / width)}`] ?? 0,
  ),
  memory: new Uint8Array(width * height),
});

const full = { calm: false, short: false };
const plan = (s: Scene, f: Frame = frame(), options = full): Plan =>
  planScene(s, f, options) as Plan;

describe('who is in view', () => {
  test('with both in view, the shot goes from the one to the other', () => {
    const drawn = plan(scene());
    expect(drawn.origin).toEqual({ x: 1.5, y: 1.5 });
    expect(drawn.target).toEqual({ x: 6.5, y: 1.5 });
    expect(drawn.flight).toMatchObject({
      from: { x: 1.5, y: 1.5 },
      to: { x: 6.5, y: 1.5 },
      angle: 0,
      length: 5,
      exits: false,
    });
  });

  test('a creature of more cells is aimed at by its middle', () => {
    const drawn = plan(scene({ target: orc }), frame({ tokens: [ARIA, token('orc', 4, 3, 3)] }));
    expect(drawn.target).toEqual({ x: 5.5, y: 4.5 });
  });

  test('an attacker that is not in view leaves only the impact, with nothing of where it came from', () => {
    const drawn = plan(scene(), frame({ tokens: [GOBLIN] }));
    expect(drawn.origin).toBeNull();
    expect(drawn.flight).toBeNull();
    expect(drawn.target).toEqual({ x: 6.5, y: 1.5 });
    expect(drawn.verdict).toBe('hit');
    expect(drawn.amount).toBe(7);
    expect(drawn.impactAt).toBe(0);
  });

  test('an attacker that the line does not show leaves only the impact', () => {
    const drawn = plan(scene({ by: null }));
    expect(drawn.origin).toBeNull();
    expect(drawn.flight).toBeNull();
    expect(drawn.target).not.toBeNull();
  });

  test('a target that is not in view leaves only the gesture, and tells nothing of the result', () => {
    const drawn = plan(scene({ verdict: 'miss', amount: 3 }), frame({ tokens: [ARIA] }));
    expect(drawn.origin).toEqual({ x: 1.5, y: 1.5 });
    expect(drawn.flight).toBeNull();
    expect(drawn.target).toBeNull();
    expect(drawn.verdict).toBeNull();
    expect(drawn.amount).toBeNull();
    expect(drawn.words).toBeNull();
    expect(drawn.impactAt).toBe(0);
  });

  test('a target that the line does not show leaves only the gesture', () => {
    const drawn = plan(scene({ target: null }));
    expect(drawn.origin).not.toBeNull();
    expect(drawn.target).toBeNull();
  });

  test('with none of them in view there is nothing to draw', () => {
    expect(planScene(scene(), frame({ tokens: [] }), full)).toBeNull();
    expect(planScene(scene({ by: null, target: null }), frame(), full)).toBeNull();
  });

  test('on the very same spot the two make no shot', () => {
    const drawn = plan(scene({ target: orc }), frame({ tokens: [ARIA, token('orc', 1, 1)] }));
    expect(drawn.flight).toBeNull();
    expect(drawn.origin).toEqual(drawn.target);
    expect(drawn.impactAt).toBe(180);
  });

  test.each([
    [true, false],
    [false, true],
  ])('a scene told from %s is not drawn on a board looked at from %s', (truth, whole) => {
    expect(planScene(scene({ truth }), frame({ whole }), full)).toBeNull();
    expect(planScene(scene({ truth }), frame({ whole: truth }), full)).not.toBeNull();
  });
});

describe('the fog between the two', () => {
  const across = { '3,1': 255 };

  test('stops the flight but not the exit and the impact', () => {
    const drawn = plan(scene(), frame({ fog: fogOf(across) }));
    expect(drawn.flight).toBeNull();
    expect(drawn.origin).not.toBeNull();
    expect(drawn.target).not.toBeNull();
    expect(drawn.verdict).toBe('hit');
    expect(drawn.impactAt).toBe(305);
  });

  test('covers a remembered cell as well as an unexplored one', () => {
    expect(plan(scene(), frame({ fog: fogOf({ '3,1': 90 }) })).flight).toBeNull();
    expect(plan(scene(), frame({ fog: fogOf({ '3,1': 1 }) })).flight).toBeNull();
    expect(plan(scene(), frame({ fog: fogOf({ '3,1': 0 }) })).flight).not.toBeNull();
  });

  test('is not asked of the cells where the two stand', () => {
    expect(plan(scene(), frame({ fog: fogOf({ '1,1': 255, '6,1': 255 }) })).flight).not.toBeNull();
  });

  test('is asked of the cells next to the ends', () => {
    expect(plan(scene(), frame({ fog: fogOf({ '2,1': 255 }) })).flight).toBeNull();
    expect(plan(scene(), frame({ fog: fogOf({ '5,1': 255 }) })).flight).toBeNull();
  });

  test('a cell off the line does not matter', () => {
    expect(plan(scene(), frame({ fog: fogOf({ '3,2': 255, '3,0': 255 }) })).flight).not.toBeNull();
  });

  test('is asked of the middle cell of a creature of more cells', () => {
    const big = token('goblin', 6, 0, 3);
    const line = frame({ tokens: [ARIA, big], fog: fogOf({ '6,1': 255 }) });
    expect(plan(scene(), line).flight).toBeNull();
  });

  test('is asked of the cell where the middle of a creature of two cells is, which is its first one', () => {
    const wide = token('goblin', 6, 1, 2);
    expect(
      plan(scene(), frame({ tokens: [ARIA, wide], fog: fogOf({ '6,2': 255 }) })).flight,
    ).not.toBeNull();
    expect(
      plan(scene(), frame({ tokens: [ARIA, wide], fog: fogOf({ '4,1': 255 }) })).flight,
    ).toBeNull();
  });

  test('is not asked of the middle cell of a creature of more cells, where it stands, whichever way it lies', () => {
    const column = [token('aria', 2, 7), token('goblin', 1, 0, 3)];
    expect(
      plan(scene(), frame({ tokens: column, fog: fogOf({ '2,1': 255 }) })).flight,
    ).not.toBeNull();
    expect(plan(scene(), frame({ tokens: column, fog: fogOf({ '2,2': 255 }) })).flight).toBeNull();
    const row = [ARIA, token('goblin', 6, 0, 3)];
    expect(plan(scene(), frame({ tokens: row, fog: fogOf({ '7,1': 255 }) })).flight).not.toBeNull();
    expect(plan(scene(), frame({ tokens: row, fog: fogOf({ '5,1': 255 }) })).flight).toBeNull();
  });

  test('is only a veil to the game master looking from the master place', () => {
    const drawn = plan(scene({ truth: true }), frame({ whole: true, fog: fogOf(across) }));
    expect(drawn.flight).not.toBeNull();
  });

  test('a map with no fog hides nothing', () => {
    expect(plan(scene(), frame({ fog: null })).flight).not.toBeNull();
  });
});

describe('a miss', () => {
  const miss = (id: string, over: Partial<Scene> = {}) =>
    scene({ id, verdict: 'miss', amount: null, ...over });

  test('goes by its target, to one side or the other, and on past it', () => {
    const drawn = plan(miss('roll-0'));
    const flight = drawn.flight;
    expect(flight?.exits).toBe(true);
    expect(flight?.to.x).toBeCloseTo(7.7, 6);
    expect(flight?.to.y).toBeCloseTo(1.95, 6);
    expect(flight?.length).toBeCloseTo(Math.hypot(6.2, 0.45), 6);
    expect(flight?.angle).toBeCloseTo((Math.atan2(0.45, 6.2) * 180) / Math.PI, 6);
  });

  test('takes as long as the shot that hits, as far as the target, and goes on at the same speed', () => {
    const drawn = plan(miss('roll-0'));
    expect(drawn.impactAt).toBe(305);
    expect(drawn.flight?.ms).toBe(Math.round((305 * Math.hypot(6.2, 0.45)) / 5));
    expect(plan(scene()).flight?.ms).toBe(305);
  });

  test.each([
    ['0', 1, 0.45],
    ['1', -1, 0.45],
    ['6', 1, 0.54],
    ['7', -1, 0.54],
    ['e', 1, 0.66],
    ['f', -1, 0.66],
    ['E', 1, 0.66],
    ['g', 1, 0.45],
    ['-', 1, 0.45],
  ])('the last digit of the roll, %s, sends it to side %d at %d cells', (digit, side, offset) => {
    const flight = plan(miss(`roll-${digit}`)).flight;
    expect(flight?.to.y).toBeCloseTo(1.5 + side * offset, 6);
  });

  test('only the last character of the roll counts', () => {
    expect(plan(miss('7000')).flight?.to.y).toBeCloseTo(1.95, 6);
    expect(plan(miss('0007')).flight?.to.y).toBeCloseTo(1.5 - 0.54, 6);
  });

  test('goes by the other side of a target that lies the other way', () => {
    const left = frame({ tokens: [token('aria', 6, 1), token('goblin', 1, 1)] });
    const flight = plan(miss('roll-0'), left).flight;
    expect(flight?.to.x).toBeCloseTo(0.3, 6);
    expect(flight?.to.y).toBeCloseTo(1.05, 6);
  });

  test('goes by a target above it with the same side to its own', () => {
    const above = frame({ tokens: [token('aria', 1, 6), token('goblin', 1, 1)] });
    const flight = plan(miss('roll-0'), above).flight;
    expect(flight?.to.x).toBeCloseTo(1.5 + 0.45, 6);
    expect(flight?.to.y).toBeCloseTo(0.3, 6);
  });

  test('stops at the target when the cell behind it is covered', () => {
    const drawn = plan(miss('roll-0'), frame({ fog: fogOf({ '7,1': 255 }) }));
    expect(drawn.flight?.exits).toBe(false);
    expect(drawn.flight?.to.x).toBeCloseTo(6.5, 6);
    expect(drawn.flight?.to.y).toBeCloseTo(1.95, 6);
  });

  test('stops at the target when there is no map behind it', () => {
    const edge = frame({ tokens: [ARIA, token('goblin', 11, 1)], fog: fogOf({}) });
    expect(plan(miss('roll-0'), edge).flight?.exits).toBe(false);
    const top = frame({ tokens: [token('aria', 3, 6), token('goblin', 3, 0)], fog: fogOf({}) });
    expect(plan(miss('roll-0'), top).flight?.exits).toBe(false);
    const left = frame({ tokens: [token('aria', 6, 1), token('goblin', 0, 1)], fog: fogOf({}) });
    expect(plan(miss('roll-0'), left).flight?.exits).toBe(false);
    const bottom = frame({ tokens: [token('aria', 3, 1), token('goblin', 3, 7)], fog: fogOf({}) });
    expect(plan(miss('roll-0'), bottom).flight?.exits).toBe(false);
  });

  test('goes on when the map is there behind the target, up to its last cell', () => {
    const edge = frame({ tokens: [ARIA, token('goblin', 10, 1)], fog: fogOf({}) });
    expect(plan(miss('roll-0'), edge).flight?.exits).toBe(true);
    const bottom = frame({ tokens: [token('aria', 3, 1), token('goblin', 3, 6)], fog: fogOf({}) });
    expect(plan(miss('roll-0'), bottom).flight?.exits).toBe(true);
  });

  test('looks behind the target along the line, on the diagonal too', () => {
    const diagonal = (alphas: Record<string, number>) =>
      frame({ tokens: [token('aria', 0, 0), token('goblin', 3, 3)], fog: fogOf(alphas) });
    expect(plan(miss('roll-0'), diagonal({ '4,4': 255 })).flight?.exits).toBe(false);
    expect(plan(miss('roll-0'), diagonal({ '4,3': 255, '3,4': 255 })).flight?.exits).toBe(true);
  });

  test('the game master looking from the master place sees past the fog', () => {
    const whole = frame({ whole: true, fog: fogOf({ '7,1': 255 }) });
    expect(plan(miss('roll-0', { truth: true }), whole).flight?.exits).toBe(true);
  });

  test('a blow that misses passes beside its target and does not go on', () => {
    const near = frame({ tokens: [ARIA, token('goblin', 2, 1)] });
    const flight = plan(miss('roll-0', { range: 'melee' }), near).flight;
    expect(flight?.exits).toBe(false);
    expect(flight?.to.x).toBeCloseTo(2.5, 6);
    expect(flight?.to.y).toBeCloseTo(1.95, 6);
  });

  test('is told in words and with no number, whatever the line said', () => {
    const drawn = plan(miss('roll-0', { amount: 5 }));
    expect(drawn.verdict).toBe('miss');
    expect(drawn.words).toBe('Falla');
    expect(drawn.amount).toBeNull();
  });

  test('with no line to draw, still says it', () => {
    const drawn = plan(miss('roll-0'), frame({ fog: fogOf({ '3,1': 255 }) }));
    expect(drawn.flight).toBeNull();
    expect(drawn.words).toBe('Falla');
  });
});

describe('the result', () => {
  test('a hit is told by its number alone', () => {
    const drawn = plan(scene());
    expect(drawn.verdict).toBe('hit');
    expect(drawn.amount).toBe(7);
    expect(drawn.words).toBeNull();
  });

  test('a hit with no number is told in words', () => {
    const drawn = plan(scene({ amount: null }));
    expect(drawn.amount).toBeNull();
    expect(drawn.words).toBe('Impacta');
  });

  test('a critical hit is told by its number and in words', () => {
    const drawn = plan(scene({ verdict: 'crit', amount: 12 }));
    expect(drawn.amount).toBe(12);
    expect(drawn.words).toBe('¡Crítico!');
  });

  test('a critical hit with no number is told in words', () => {
    expect(plan(scene({ verdict: 'crit', amount: null })).words).toBe('¡Crítico!');
  });

  test('a line that does not say how it went tells nothing, not even a miss', () => {
    const drawn = plan(scene({ verdict: null, amount: 7 }));
    expect(drawn.verdict).toBeNull();
    expect(drawn.amount).toBeNull();
    expect(drawn.words).toBeNull();
    expect(drawn.flight).not.toBeNull();
    expect(drawn.target).not.toBeNull();
  });
});

describe('the weapon', () => {
  test.each([
    ['ranged', undefined, 'arrow'],
    ['ranged', 'piercing', 'arrow'],
    ['ranged', 'slashing', 'thrown'],
    ['ranged', 'bludgeoning', 'thrown'],
    ['ranged', 'fire', 'bolt'],
    ['ranged', 'force', 'bolt'],
    ['melee', undefined, 'slash'],
    ['melee', 'slashing', 'slash'],
    ['melee', 'piercing', 'thrust'],
    ['melee', 'bludgeoning', 'bash'],
    ['melee', 'fire', 'slash'],
  ] as const)('a %s attack of %s is a %s', (range, damageTypeId, weapon) => {
    expect(plan(scene({ range, damageTypeId })).weapon).toBe(weapon);
  });
});

describe('the time', () => {
  const at = (cells: number) => frame({ tokens: [ARIA, token('goblin', 1 + cells, 1)] });

  test('a shot takes 180 ms and 25 more for every cell', () => {
    expect(plan(scene(), at(1)).impactAt).toBe(205);
    expect(plan(scene(), at(5)).impactAt).toBe(305);
    expect(plan(scene(), at(10)).impactAt).toBe(430);
  });

  test('the time of a shot is rounded to the millisecond', () => {
    const slanted = frame({ tokens: [ARIA, token('goblin', 3, 0)] });
    expect(plan(scene(), slanted).impactAt).toBe(236);
  });

  test('a shot takes no more than 450 ms', () => {
    expect(plan(scene(), at(11)).impactAt).toBe(450);
    expect(plan(scene(), at(40)).impactAt).toBe(450);
  });

  test('the cells are counted along the way, even a slanting one', () => {
    const slanted = frame({ tokens: [ARIA, token('goblin', 4, 4)] });
    expect(plan(scene(), slanted).impactAt).toBe(286);
  });

  test('a blow takes 200 ms whatever the distance', () => {
    expect(plan(scene({ range: 'melee' }), at(1)).impactAt).toBe(200);
    expect(plan(scene({ range: 'melee' }), at(4)).impactAt).toBe(200);
  });

  test('the burst lasts 300 ms, what is written 800, and the scene is over then', () => {
    const drawn = plan(scene());
    expect(drawn.impactMs).toBe(300);
    expect(drawn.readMs).toBe(800);
    expect(drawn.length).toBe(305 + 800);
  });

  test('the next scene may start 250 ms after the impact, and no sooner than 340 ms', () => {
    expect(plan(scene()).gap).toBe(555);
    expect(plan(scene({ range: 'melee' })).gap).toBe(450);
    expect(plan(scene(), frame({ tokens: [GOBLIN] })).gap).toBe(340);
    expect(plan(scene(), at(1)).gap).toBe(455);
  });

  test('a scene with another waiting behind it is short: the shot is quick, the burst brief and the gap tight', () => {
    const short = { calm: false, short: true };
    const drawn = plan(scene(), frame(), short);
    expect(drawn.impactAt).toBe(140);
    expect(drawn.flight?.ms).toBe(140);
    expect(drawn.impactMs).toBe(220);
    expect(drawn.readMs).toBe(500);
    expect(drawn.length).toBe(640);
    expect(drawn.gap).toBe(340);
    expect(plan(scene({ range: 'melee' }), frame(), short).impactAt).toBe(140);
  });

  test('the time of a miss is rounded to the millisecond', () => {
    const drawn = plan(
      scene({ id: 'roll-0', verdict: 'miss', amount: null }),
      frame({ tokens: [ARIA, token('goblin', 3, 1)] }),
    );
    expect(drawn.flight?.ms).toBe(372);
  });

  test('a short scene that misses goes on at the speed of the short shot', () => {
    const drawn = plan(scene({ verdict: 'miss', amount: null }), frame(), {
      calm: false,
      short: true,
    });
    expect(drawn.flight?.ms).toBe(Math.round((140 * Math.hypot(6.2, 0.45)) / 5));
  });
});

describe('the calm version', () => {
  const calm = { calm: true, short: false };

  test('nothing travels: everything is there from the start and for 900 ms', () => {
    const drawn = plan(scene(), frame(), calm);
    expect(drawn.calm).toBe(true);
    expect(drawn.impactAt).toBe(0);
    expect(drawn.impactMs).toBe(900);
    expect(drawn.readMs).toBe(900);
    expect(drawn.length).toBe(900);
    expect(drawn.gap).toBe(600);
  });

  test('draws the way between the two and tells the same', () => {
    const drawn = plan(scene({ verdict: 'crit', amount: 9 }), frame(), calm);
    expect(drawn.flight).toEqual({
      from: { x: 1.5, y: 1.5 },
      to: { x: 6.5, y: 1.5 },
      ms: 0,
      angle: 0,
      length: 5,
      exits: false,
    });
    expect(drawn.verdict).toBe('crit');
    expect(drawn.amount).toBe(9);
    expect(drawn.words).toBe('¡Crítico!');
  });

  test('a miss does not go by the target: it is told by a mark on it', () => {
    const drawn = plan(scene({ verdict: 'miss', amount: null }), frame(), calm);
    expect(drawn.flight?.to).toEqual({ x: 6.5, y: 1.5 });
    expect(drawn.words).toBe('Falla');
  });

  test('draws no way across fog, and keeps what it knows of each end', () => {
    const drawn = plan(scene(), frame({ fog: fogOf({ '3,1': 255 }) }), calm);
    expect(drawn.flight).toBeNull();
    expect(drawn.origin).not.toBeNull();
    expect(drawn.target).not.toBeNull();
  });

  test('is short when another waits: 500 ms, and a gap of 340', () => {
    const drawn = plan(scene(), frame(), { calm: true, short: true });
    expect(drawn.impactMs).toBe(500);
    expect(drawn.readMs).toBe(500);
    expect(drawn.length).toBe(500);
    expect(drawn.gap).toBe(340);
  });

  test('has the same ends in view as the full version', () => {
    expect(plan(scene(), frame({ tokens: [GOBLIN] }), calm).origin).toBeNull();
    expect(plan(scene(), frame({ tokens: [ARIA] }), calm).target).toBeNull();
    expect(planScene(scene(), frame({ tokens: [] }), calm)).toBeNull();
  });
});

describe('the angle', () => {
  test.each([
    [6, 1, 0],
    [1, 6, 90],
    [-4, 1, 180],
    [1, -4, -90],
  ])('towards the cell %d, %d', (x, y, degrees) => {
    const drawn = plan(
      scene({ target: orc }),
      frame({ tokens: [token('aria', 1, 1), token('orc', x, y)] }),
    );
    expect(drawn.flight?.angle).toBeCloseTo(degrees, 6);
  });
});
