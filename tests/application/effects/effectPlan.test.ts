import { describe, expect, test } from 'vitest';
import type { FogShade } from '../../../src/application/board/table/fogShade';
import { planScene } from '../../../src/application/effects/effectPlan';
import type {
  AreaPlan,
  AttackPlan,
  Frame,
  Placed,
} from '../../../src/application/effects/plan/Plan';
import type {
  AreaScene,
  AttackScene,
  FallScene,
  HealScene,
  ShieldScene,
} from '../../../src/application/effects/scenes';
import type { Signature } from '../../../src/application/gamelog/combatEvents';
import { cellCode } from '../../../src/domain/board/areaCells';
import { aria, goblin, ogre, orc } from './lines';

const scene = (over: Partial<AttackScene> = {}): AttackScene => ({
  kind: 'attack',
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
  bounds: { width: 12, height: 8 },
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
const plan = (s: AttackScene, f: Frame = frame(), options = full): AttackPlan =>
  planScene(s, f, options) as AttackPlan;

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
  const miss = (id: string, over: Partial<AttackScene> = {}) =>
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

describe('what is planned', () => {
  test('is an attack for the scene of one', () => {
    expect(plan(scene()).kind).toBe('attack');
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

describe('the type of damage', () => {
  test.each([
    ['acid', 'ácido'],
    ['cold', 'frío'],
    ['fire', 'fuego'],
    ['force', 'fuerza'],
    ['lightning', 'relámpago'],
    ['necrotic', 'necrótico'],
    ['poison', 'veneno'],
    ['psychic', 'psíquico'],
    ['radiant', 'radiante'],
    ['thunder', 'trueno'],
  ])('%s has a colour of its own and is told in words as %s', (damageTypeId, name) => {
    const drawn = plan(scene({ damageTypeId }));
    expect(drawn.tint).toBe(damageTypeId);
    expect(drawn.typeName).toBe(name);
  });

  test.each(['piercing', 'slashing', 'bludgeoning', 'mystery', undefined])(
    '%s is told by the weapon alone',
    (damageTypeId) => {
      const drawn = plan(scene({ damageTypeId }));
      expect(drawn.tint).toBeNull();
      expect(drawn.typeName).toBeNull();
    },
  );

  test('is told for a hit, a crit and a miss alike, beside what is written of it', () => {
    const miss = plan(scene({ damageTypeId: 'fire', verdict: 'miss', amount: null }));
    expect(miss.typeName).toBe('fuego');
    expect(miss.words).toBe('Falla');
    expect(plan(scene({ damageTypeId: 'fire', verdict: 'crit' })).words).toBe('¡Crítico!');
  });
});

describe('an area', () => {
  const ORC = token('orc', 6, 4);
  const OGRE = token('ogre', 9, 1);
  const hit = (who: Signature, amount: number | null = 6) => ({ who, amount });
  const area = (over: Partial<AreaScene> = {}): AreaScene => ({
    kind: 'area',
    id: 'area:1',
    truth: false,
    by: aria,
    damageTypeId: 'fire',
    cells: null,
    hits: [hit(goblin), hit(orc, 4)],
    seqs: [1, 2],
    ...over,
  });
  const disc = ({ blast }: AreaPlan) => blast as Extract<AreaPlan['blast'], { kind: 'disc' }>;
  const drawn = (s: AreaScene, f: Frame = frame({ tokens: [ARIA, GOBLIN, ORC] }), o = full) =>
    planScene(s, f, o) as AreaPlan;

  test('is a shot to the middle of the creatures in view, and a blow on each', () => {
    const plan = drawn(area());
    expect(plan.kind).toBe('area');
    expect(plan.origin).toEqual({ x: 1.5, y: 1.5 });
    expect(disc(plan).centre).toEqual({ x: 6.5, y: 3 });
    expect(plan.flight).toMatchObject({
      from: { x: 1.5, y: 1.5 },
      to: { x: 6.5, y: 3 },
      exits: false,
      length: Math.hypot(5, 1.5),
    });
    expect(plan.flight?.angle).toBeCloseTo((Math.atan2(1.5, 5) * 180) / Math.PI, 6);
    expect(plan.landings).toEqual([
      { at: { x: 6.5, y: 1.5 }, verdict: 'hit', amount: 6, words: null },
      { at: { x: 6.5, y: 4.5 }, verdict: 'hit', amount: 4, words: null },
    ]);
    expect(plan.tint).toBe('fire');
    expect(plan.typeName).toBe('fuego');
  });

  test('has the middle of those in view only: one that is not leaves it where it is', () => {
    const three = area({ hits: [hit(goblin), hit(orc), hit(ogre)] });
    expect(disc(drawn(three, frame({ tokens: [ARIA, GOBLIN, ORC, OGRE] }))).centre).toEqual({
      x: (6.5 + 6.5 + 9.5) / 3,
      y: (1.5 + 4.5 + 1.5) / 3,
    });
    const without = drawn(three, frame({ tokens: [ARIA, GOBLIN, ORC] }));
    expect(disc(without).centre).toEqual({ x: 6.5, y: 3 });
    expect(without.landings.map(({ at }) => at)).toEqual([
      { x: 6.5, y: 1.5 },
      { x: 6.5, y: 4.5 },
    ]);
  });

  test('is told of the one that is in view when only one is', () => {
    const plan = drawn(area(), frame({ tokens: [ARIA, GOBLIN] }));
    expect(disc(plan).centre).toEqual({ x: 6.5, y: 1.5 });
    expect(plan.landings).toHaveLength(1);
  });

  test('has nothing to draw when none of its creatures is in view, or told from the other place', () => {
    expect(planScene(area(), frame({ tokens: [ARIA] }), full)).toBeNull();
    expect(
      planScene(area({ truth: true }), frame({ tokens: [ARIA, GOBLIN, ORC] }), full),
    ).toBeNull();
    expect(
      planScene(area({ truth: true }), frame({ tokens: [ARIA, GOBLIN, ORC], whole: true }), full),
    ).not.toBeNull();
  });

  test('from a creature that is not in view or not told is only the blow, with no way and no origin', () => {
    for (const plan of [
      drawn(area(), frame({ tokens: [GOBLIN, ORC] })),
      drawn(area({ by: null })),
    ]) {
      expect(plan.origin).toBeNull();
      expect(plan.flight).toBeNull();
      expect(plan.impactAt).toBe(0);
      expect(plan.landings).toHaveLength(2);
    }
  });

  test('takes as long as a shot to its middle: 180 ms and 25 for each cell, no more than 450', () => {
    expect(drawn(area()).impactAt).toBe(Math.round(180 + 25 * Math.hypot(5, 1.5)));
    const far = drawn(
      area(),
      frame({ tokens: [token('aria', 1, 1), token('goblin', 30, 1), token('orc', 30, 3)] }),
    );
    expect(far.impactAt).toBe(450);
    expect(far.flight?.ms).toBe(450);
  });

  test('is told by its shot when it is short, and its burst is brief', () => {
    const plan = drawn(area(), frame({ tokens: [ARIA, GOBLIN, ORC] }), {
      calm: false,
      short: true,
    });
    expect(plan.impactAt).toBe(140);
    expect(plan.flight?.ms).toBe(140);
    expect(plan.impactMs).toBe(220);
    expect(plan.gap).toBe(340);
  });

  test('is stopped by fog on the way, and by fog on the middle, but keeps the blow and its time', () => {
    const along = drawn(area(), frame({ tokens: [ARIA, GOBLIN, ORC], fog: fogOf({ '3,2': 255 }) }));
    expect(along.flight).toBeNull();
    expect(along.origin).toEqual({ x: 1.5, y: 1.5 });
    expect(along.impactAt).toBe(Math.round(180 + 25 * Math.hypot(5, 1.5)));
    expect(along.landings).toHaveLength(2);
    const middle = drawn(
      area(),
      frame({ tokens: [ARIA, GOBLIN, ORC], fog: fogOf({ '6,3': 255 }) }),
    );
    expect(middle.flight).toBeNull();
  });

  test('is not stopped by the cell where the shooter stands', () => {
    const covered = frame({ tokens: [ARIA, GOBLIN, ORC], fog: fogOf({ '1,1': 255 }) });
    expect(drawn(area(), covered).flight).not.toBeNull();
  });

  test('is only a veil to the game master', () => {
    const whole = frame({ tokens: [ARIA, GOBLIN, ORC], fog: fogOf({ '3,2': 255 }), whole: true });
    expect(drawn(area({ truth: true }), whole).flight).not.toBeNull();
  });

  test('from the very middle makes no shot', () => {
    const plan = drawn(
      area(),
      frame({ tokens: [token('aria', 6, 3), token('goblin', 6, 2), ORC] }),
    );
    expect(plan.flight).toBeNull();
    expect(plan.origin).toEqual({ x: 6.5, y: 3.5 });
    expect(disc(plan).centre).toEqual({ x: 6.5, y: 3.5 });
  });

  test('reaches 3/4 of a cell past the creature that is farthest from the middle, and at least a cell and a half', () => {
    expect(disc(drawn(area())).radius).toBe(1.5 + 0.75);
    const near = drawn(
      area(),
      frame({ tokens: [ARIA, token('goblin', 6, 1), token('orc', 6, 2)] }),
    );
    expect(disc(near).radius).toBe(1.5);
    const far = drawn(
      area({ hits: [hit(goblin), hit(orc), hit(ogre)] }),
      frame({ tokens: [ARIA, token('goblin', 4, 1), token('orc', 4, 2), token('ogre', 12, 1)] }),
    );
    expect(disc(far).radius).toBeCloseTo(Math.hypot(16 / 3, 1 / 3) + 0.75, 9);
  });

  test('tells what a creature lost, or says it was hit when it does not say', () => {
    const plan = drawn(area({ hits: [hit(goblin, null), hit(orc, 4)] }));
    expect(plan.landings.map(({ words, amount }) => [words, amount])).toEqual([
      ['Impacta', null],
      [null, 4],
    ]);
  });

  test('is still in the calm version: the shot is a way with no time, the blow is at once', () => {
    const plan = drawn(area(), frame({ tokens: [ARIA, GOBLIN, ORC] }), {
      calm: true,
      short: false,
    });
    expect(plan.calm).toBe(true);
    expect(plan.flight?.ms).toBe(0);
    expect(plan.impactAt).toBe(0);
    expect(plan.impactMs).toBe(900);
    expect(plan.gap).toBe(600);
    expect(disc(plan).centre).toEqual({ x: 6.5, y: 3 });
  });

  test('is a type with no colour when it is a weapon or has none', () => {
    expect(drawn(area({ damageTypeId: 'slashing' })).tint).toBeNull();
    expect(drawn(area({ damageTypeId: undefined })).typeName).toBeNull();
  });
});

describe('a heal, a saving throw that is passed and a fall', () => {
  const heal: HealScene = {
    kind: 'heal',
    id: 'heal:1',
    truth: false,
    who: goblin,
    amount: 5,
    seqs: [1],
  };
  const shield: ShieldScene = {
    kind: 'shield',
    id: 'shield:1',
    truth: false,
    who: goblin,
    seqs: [1],
  };
  const fall: FallScene = { kind: 'fall', id: 'fall:1', truth: false, who: orc, seqs: [1] };
  const ORC = token('orc', 4, 3, 2);
  const view = frame({ tokens: [ARIA, GOBLIN, ORC] });

  test('are drawn on the creature, by its middle', () => {
    expect(planScene(heal, view, full)).toMatchObject({
      kind: 'heal',
      at: { x: 6.5, y: 1.5 },
      amount: 5,
    });
    expect(planScene(shield, view, full)).toMatchObject({
      kind: 'shield',
      at: { x: 6.5, y: 1.5 },
      words: 'Supera',
    });
    expect(planScene(fall, view, full)).toMatchObject({
      kind: 'fall',
      at: { x: 5, y: 4 },
      size: 2,
    });
  });

  test.each([heal, shield, fall])(
    'of a creature that is not in view, or told from the other place, is nothing ($kind)',
    (scene) => {
      expect(planScene(scene, frame({ tokens: [ARIA] }), full)).toBeNull();
      expect(planScene({ ...scene, truth: true }, view, full)).toBeNull();
    },
  );

  test.each([heal, shield, fall])(
    'start at once and last as long as a result is read ($kind)',
    (scene) => {
      expect(planScene(scene, view, full)).toMatchObject({
        impactAt: 0,
        impactMs: 300,
        readMs: 800,
        length: 800,
        gap: 340,
        calm: false,
      });
      expect(planScene(scene, view, { calm: false, short: true })).toMatchObject({
        impactAt: 0,
        impactMs: 220,
        readMs: 500,
        length: 500,
        gap: 340,
      });
      expect(planScene(scene, view, { calm: true, short: false })).toMatchObject({
        calm: true,
        impactMs: 900,
        readMs: 900,
        length: 900,
        gap: 600,
      });
    },
  );

  test('a heal that does not say how much has no number', () => {
    expect(planScene({ ...heal, amount: null }, view, full)).toMatchObject({ amount: null });
  });
});

describe('an area with its cells', () => {
  const codes = (...cells: [number, number][]) => cells.map(([x, y]) => cellCode({ x, y }));
  const hit = (who: Signature, amount: number | null = 6) => ({ who, amount });
  const covering = (cells: readonly number[], over: Partial<AreaScene> = {}): AreaScene => ({
    kind: 'area',
    id: 'area:1',
    truth: false,
    by: aria,
    damageTypeId: 'fire',
    cells,
    hits: [hit(goblin)],
    seqs: [1, 2],
    ...over,
  });
  const GROUND = codes([6, 1], [6, 2], [7, 1], [7, 2]);
  const drawn = (scene: AreaScene, over: Partial<Frame> = {}, options = full) =>
    planScene(scene, frame(over), options) as AreaPlan;

  test('is drawn on those cells, whoever is in view, with a blow on each creature that is', () => {
    const plan = drawn(covering(GROUND));
    expect(plan.blast).toEqual({
      kind: 'cells',
      cells: [
        { x: 6, y: 1 },
        { x: 6, y: 2 },
        { x: 7, y: 1 },
        { x: 7, y: 2 },
      ],
    });
    expect(plan.landings).toEqual([
      { at: { x: 6.5, y: 1.5 }, verdict: 'hit', amount: 6, words: null },
    ]);
    const empty = drawn(covering(GROUND), { tokens: [ARIA] });
    expect(empty.landings).toEqual([]);
    expect(empty.blast.kind).toBe('cells');
    expect(drawn(covering(GROUND, { hits: [] }), { tokens: [ARIA] })).not.toBeNull();
  });

  test('is shot at the middle of its cells, which no creature moves', () => {
    const plan = drawn(covering(GROUND), { tokens: [ARIA, GOBLIN, token('orc', 6, 4)] });
    expect(plan.flight).toMatchObject({
      from: { x: 1.5, y: 1.5 },
      to: { x: 7, y: 2 },
      exits: false,
    });
    const alone = drawn(covering(GROUND), { tokens: [ARIA] });
    expect(alone.flight?.to).toEqual({ x: 7, y: 2 });
    expect(alone.impactAt).toBe(Math.round(180 + 25 * Math.hypot(5.5, 0.5)));
  });

  test('has no way when the shooter is not in view, and still has its ground', () => {
    const plan = drawn(covering(GROUND), { tokens: [GOBLIN] });
    expect(plan.origin).toBeNull();
    expect(plan.flight).toBeNull();
    expect(plan.blast.kind).toBe('cells');
  });

  test('is stopped by fog on the way to the middle of its cells', () => {
    expect(drawn(covering(GROUND), { fog: fogOf({ '3,1': 255 }) }).flight).toBeNull();
    expect(drawn(covering(GROUND), { fog: fogOf({ '7,2': 255 }) }).flight).toBeNull();
  });

  test('is the disc round the creatures when no cells are told', () => {
    const plan = drawn(covering(GROUND, { cells: null, hits: [hit(goblin), hit(orc)] }), {
      tokens: [ARIA, GOBLIN, token('orc', 6, 4)],
    });
    expect(plan.blast).toMatchObject({ kind: 'disc', centre: { x: 6.5, y: 3 } });
  });

  test('has nothing to draw when it is told from the other place', () => {
    expect(planScene(covering(GROUND, { truth: true }), frame(), full)).toBeNull();
  });

  describe('writes its type of damage', () => {
    const tagged = (cells: number[], over: Partial<Frame> = {}, hits = [hit(goblin)]) =>
      drawn(covering(cells, { hits }), over).tag;

    test('under the lowest of its cells, in the middle of them, when the map has room beneath', () => {
      expect(tagged(GROUND)).toEqual({ at: { x: 7, y: 3 }, above: false, within: 12 });
    });

    test('under the lowest creature when it stands lower than the cells', () => {
      const lower = token('goblin', 6, 5);
      expect(tagged(GROUND, { tokens: [ARIA, lower], bounds: { width: 12, height: 20 } })).toEqual({
        at: { x: 7, y: 5.5 + 0.75 },
        above: false,
        within: 12,
      });
    });

    test('under the area when it ends two cells before the edge of the map, and above it when it ends closer', () => {
      const edge = codes([6, 5], [6, 6]);
      expect(tagged(edge, { bounds: { width: 12, height: 9 } }).above).toBe(false);
      expect(tagged(edge, { bounds: { width: 12, height: 8 } }).above).toBe(true);
    });

    test('above the highest of its cells, or of its creatures when one stands higher', () => {
      const bottom = codes([6, 5], [6, 6]);
      const tall = { tokens: [ARIA, token('goblin', 6, 5)], bounds: { width: 12, height: 8 } };
      expect(tagged(bottom, tall)).toEqual({ at: { x: 6.5, y: 5 }, above: true, within: 12 });
      const high = { tokens: [ARIA, token('goblin', 6, 2)], bounds: { width: 12, height: 8 } };
      expect(tagged(bottom, high).at).toEqual({ x: 6.5, y: 2.5 });
    });

    test('goes where there is more room when there is little on both sides', () => {
      const top = codes([6, 0], [6, 1], [6, 2], [6, 3], [6, 4]);
      const tight = (cells: number[], height: number) =>
        tagged(cells, { tokens: [ARIA, token('goblin', 6, 2)], bounds: { width: 12, height } })
          .above;
      expect(tight(top, 6)).toBe(false);
      expect(tight(codes([6, 4], [6, 5], [6, 6], [6, 7]), 10)).toBe(false);
      expect(tight(codes([6, 4], [6, 5], [6, 6], [6, 7]), 9)).toBe(true);
      expect(tight(codes([6, 1], [6, 2], [6, 3], [6, 4], [6, 5]), 6)).toBe(true);
      expect(tight(codes([6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5]), 6)).toBe(false);
    });

    test('keeps the width of the map, for the word to be kept within it', () => {
      expect(tagged(GROUND, { bounds: { width: 30, height: 20 } }).within).toBe(30);
    });

    test('of a disc is under its edge, or above the highest creature when the map ends too soon', () => {
      const orc = token('orc', 6, 4);
      const hits = [hit(goblin), hit({ tokenId: 'orc', name: 'Orco' })];
      const disc = (over: Partial<Frame>) =>
        drawn(covering([], { cells: null, hits }), { tokens: [ARIA, GOBLIN, orc], ...over }).tag;
      expect(disc({})).toEqual({ at: { x: 6.5, y: 3 + 2.25 }, above: false, within: 12 });
      const low = [token('aria', 1, 1), token('goblin', 6, 5), token('orc', 6, 6)];
      expect(disc({ tokens: low, bounds: { width: 12, height: 9 } })).toEqual({
        at: { x: 6.5, y: 4.5 },
        above: true,
        within: 12,
      });
      expect(disc({ tokens: low, bounds: { width: 12, height: 10 } }).above).toBe(false);
    });

    test('of a disc wider than it is tall is under the edge of the disc, not under the creatures', () => {
      const tokens = [ARIA, token('goblin', 4, 3), token('orc', 8, 3)];
      const hits = [hit(goblin), hit({ tokenId: 'orc', name: 'Orco' })];
      const plan = drawn(covering([], { cells: null, hits }), {
        tokens,
        bounds: { width: 12, height: 12 },
      });
      expect(plan.tag).toEqual({ at: { x: 6.5, y: 3.5 + 2.75 }, above: false, within: 12 });
    });
  });
});
