import { describe, expect, test } from 'vitest';
import { DIE_SIDES, dieShape } from '../../../src/application/dice/dieFaces';
import { orientDie, posePath, ROLL_DURATION_MS } from '../../../src/application/dice/posePath';
import { dot, rotate, UP } from '../../../src/application/dice/vector';

const SEEDS = [0, 1, 2, 7, 42, 1234, 65535, 2 ** 31, 4294967295, 3141592653];
const TIMES = [0, 0.05, 0.25, 0.5, 0.75, 0.999, 1];

describe('posePath', () => {
  test('lasts about a second and a half, fixed', () => {
    expect(ROLL_DURATION_MS).toBe(1600);
  });

  test('is the same for the same seed and time, in any order of calls', () => {
    for (const seed of SEEDS) {
      for (const t of TIMES) {
        const first = posePath(seed, t);
        posePath(seed + 1, t);
        posePath(seed, 1 - t);
        expect(posePath(seed, t)).toEqual(first);
      }
    }
  });

  test('differs between seeds', () => {
    const seen = new Set(SEEDS.map((seed) => JSON.stringify(posePath(seed, 0.5))));
    expect(seen.size).toBe(SEEDS.length);
  });

  test('stays inside the play zone and never goes under the table', () => {
    for (let seed = 0; seed < 300; seed++) {
      for (let step = 0; step <= 40; step++) {
        const pose = posePath(seed * 7919, step / 40);
        expect(pose.x).toBeGreaterThanOrEqual(0);
        expect(pose.x).toBeLessThanOrEqual(1);
        expect(pose.y).toBeGreaterThanOrEqual(0);
        expect(pose.y).toBeLessThanOrEqual(1);
        expect(pose.z).toBeGreaterThanOrEqual(0);
        expect(pose.z).toBeLessThanOrEqual(1.4);
      }
    }
  });

  test('comes in from a side, lands near the middle and rests', () => {
    for (let seed = 0; seed < 100; seed++) {
      const start = posePath(seed, 0);
      const end = posePath(seed, 1);
      expect([0.08, 0.92]).toContain(start.x);
      expect(start.y).toBeGreaterThanOrEqual(0.2);
      expect(start.y).toBeLessThanOrEqual(0.8);
      expect(start.z).toBe(0);
      expect(end.x).toBeGreaterThanOrEqual(0.35);
      expect(end.x).toBeLessThanOrEqual(0.65);
      expect(end.y).toBeGreaterThanOrEqual(0.35);
      expect(end.y).toBeLessThanOrEqual(0.65);
      expect(end.z).toBe(0);
    }
  });

  test('comes in from both sides, depending on the seed', () => {
    const starts = new Set<number>();
    for (let seed = 0; seed < 60; seed++) starts.add(posePath(seed, 0).x);
    expect([...starts].sort()).toEqual([0.08, 0.92]);
  });

  test('spins both ways, depending on the seed', () => {
    const senses = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const [x, y, z] = posePath(seed, 0.1).spin;
      senses.add(Math.sign(x + y + z));
    }
    expect(senses.size).toBe(2);
  });

  test('bounces three times: the height touches the table twice on the way and ends there', () => {
    const heights = Array.from({ length: 1001 }, (_, i) => posePath(5, i / 1000).z);
    let landings = 0;
    for (let i = 1; i < heights.length - 1; i++) {
      if (heights[i]! < heights[i - 1]! && heights[i]! <= heights[i + 1]! && heights[i]! < 0.01) {
        landings += 1;
      }
    }
    expect(landings).toBe(2);
    expect(heights[1000]).toBe(0);
    const peaks = [0.1, 0.4, 0.7].map((from) =>
      Math.max(...heights.slice(from * 1000, (from + 0.3) * 1000)),
    );
    expect(peaks[0]!).toBeGreaterThan(peaks[1]!);
    expect(peaks[1]!).toBeGreaterThan(peaks[2]!);
  });

  test('accumulates spin that unwinds to nothing at the end', () => {
    for (const seed of SEEDS) {
      for (const [i, value] of posePath(seed, 1).spin.entries()) {
        expect(value).toBeCloseTo(i === 3 ? 1 : 0, 12);
      }
      const early = posePath(seed, 0).spin;
      expect(Math.abs(early[3])).toBeLessThan(1);
      const turned = (t: number) => 2 * Math.acos(Math.min(1, Math.abs(posePath(seed, t).spin[3])));
      expect(turned(0.5)).not.toBeCloseTo(0, 3);
    }
  });

  test('clamps the time to the roll', () => {
    expect(posePath(9, -3)).toEqual(posePath(9, 0));
    expect(posePath(9, 12)).toEqual(posePath(9, 1));
  });

  test('moves with the time', () => {
    expect(posePath(11, 0.3)).not.toEqual(posePath(11, 0.31));
  });

  test('has a yaw within one full turn', () => {
    for (const seed of SEEDS) {
      const { yaw } = posePath(seed, 1);
      expect(yaw).toBeGreaterThanOrEqual(0);
      expect(yaw).toBeLessThanOrEqual(2 * Math.PI);
    }
    expect(new Set(SEEDS.map((seed) => posePath(seed, 1).yaw)).size).toBe(SEEDS.length);
  });
});

describe('orientDie', () => {
  test.each(DIE_SIDES)(
    'leaves the requested face of a d%i on top at t = 1, for every face',
    (sides) => {
      for (const seed of SEEDS) {
        for (const face of dieShape(sides).faces) {
          const top = rotate(orientDie(sides, face.value, posePath(seed, 1)), face.top);
          expect(dot(top, UP)).toBeGreaterThan(1 - 1e-9);
        }
      }
    },
  );

  test('leaves the other faces away from the top', () => {
    for (const sides of [6, 8, 12, 20] as const) {
      const { faces } = dieShape(sides);
      for (const wanted of faces) {
        const q = orientDie(sides, wanted.value, posePath(3, 1));
        for (const other of faces.filter((face) => face !== wanted)) {
          expect(dot(rotate(q, other.top), UP)).toBeLessThan(1 - 1e-3);
        }
      }
    }
  });

  test('puts the d4 vertex of the value on top, resting on the opposite face', () => {
    const shape = dieShape(4);
    for (const face of shape.faces) {
      const q = orientDie(4, face.value, posePath(8, 1));
      const vertex = rotate(q, shape.vertices[face.value - 1]!);
      expect(vertex[1] / Math.hypot(...vertex)).toBeGreaterThan(1 - 1e-9);
      expect(dot(rotate(q, face.normal), UP)).toBeLessThan(-1 + 1e-9);
    }
  });

  test('tumbles before the end: the face is not on top yet', () => {
    const top = rotate(
      orientDie(20, 20, posePath(5, 0.2)),
      dieShape(20).faces.find((f) => f.value === 20)!.top,
    );
    expect(dot(top, UP)).toBeLessThan(0.99);
  });

  test('is a unit quaternion', () => {
    for (const t of TIMES) {
      const q = orientDie(12, 5, posePath(77, t));
      expect(Math.hypot(...q)).toBeCloseTo(1, 9);
    }
  });

  test('is the same for the same inputs', () => {
    expect(orientDie(10, 3, posePath(5, 0.4))).toEqual(orientDie(10, 3, posePath(5, 0.4)));
  });

  test('refuses a face the die does not have', () => {
    expect(() => orientDie(6, 7, posePath(1, 1))).toThrow(new RangeError('A d6 has no face 7'));
    expect(() => orientDie(20, 0, posePath(1, 1))).toThrow(new RangeError('A d20 has no face 0'));
  });
});

const GOLDEN: [number, number, { x: number; y: number; z: number; yaw: number; spin: number[] }][] =
  [
    [
      1,
      0,
      {
        x: 0.92,
        y: 0.5108,
        z: 0.0,
        yaw: 2.129999819,
        spin: [0.196888395, -0.605071652, 0.768344955, -0.069060026],
      },
    ],
    [
      1,
      0.2,
      {
        x: 0.704792,
        y: 0.5080184,
        z: 0.76812498,
        yaw: 2.129999819,
        spin: [0.165044408, -0.507209645, 0.64407574, 0.548329427],
      },
    ],
    [
      1,
      0.5,
      {
        x: 0.534125,
        y: 0.5058125,
        z: 0.31549,
        yaw: 2.129999819,
        spin: [0.193227519, -0.593821156, 0.754058611, -0.203556313],
      },
    ],
    [
      1,
      0.8,
      {
        x: 0.482528,
        y: 0.5051456,
        z: 0.048007811,
        yaw: 2.129999819,
        spin: [0.022381713, -0.068782826, 0.087343272, 0.993548758],
      },
    ],
    [1, 1, { x: 0.479, y: 0.5051, z: 0.0, yaw: 2.129999819, spin: [0.0, 0.0, 0.0, 1.0] }],
    [
      424242,
      0,
      {
        x: 0.08,
        y: 0.2138,
        z: 0.0,
        yaw: 4.737521722,
        spin: [-0.052637455, 0.00420215, -0.21165565, -0.975916762],
      },
    ],
    [
      424242,
      0.2,
      {
        x: 0.2982824,
        y: 0.29798,
        z: 0.785679201,
        yaw: 4.737521722,
        spin: [-0.240602949, 0.019207798, -0.967466481, -0.075828023],
      },
    ],
    [
      424242,
      0.5,
      {
        x: 0.4713875,
        y: 0.3647375,
        z: 0.3227,
        yaw: 4.737521722,
        spin: [-0.225383779, 0.017992823, -0.906270069, -0.357145589],
      },
    ],
    [
      424242,
      0.8,
      {
        x: 0.5237216,
        y: 0.38492,
        z: 0.04910495,
        yaw: 4.737521722,
        spin: [-0.029821405, 0.0023807, -0.119912119, 0.992333664],
      },
    ],
    [424242, 1, { x: 0.5273, y: 0.3863, z: 0.0, yaw: 4.737521722, spin: [0.0, 0.0, 0.0, 1.0] }],
    [
      4294967295,
      0,
      {
        x: 0.92,
        y: 0.2564,
        z: 0.0,
        yaw: 3.330088213,
        spin: [-0.026280619, 0.110559843, -0.152850494, -0.981693729],
      },
    ],
    [
      4294967295,
      0.2,
      {
        x: 0.6965936,
        y: 0.3571232,
        z: 0.827775245,
        yaw: 3.330088213,
        spin: [-0.134914023, 0.567569338, -0.784672364, 0.209648598],
      },
    ],
    [
      4294967295,
      0.5,
      {
        x: 0.519425,
        y: 0.437,
        z: 0.33999,
        yaw: 3.330088213,
        spin: [0.128705436, -0.541450454, 0.74856265, 0.360444552],
      },
    ],
    [
      4294967295,
      0.8,
      {
        x: 0.4658624,
        y: 0.4611488,
        z: 0.051735953,
        yaw: 3.330088213,
        spin: [0.010604546, -0.044612228, 0.061677015, 0.997042245],
      },
    ],
    [4294967295, 1, { x: 0.4622, y: 0.4628, z: 0.0, yaw: 3.330088213, spin: [0.0, 0.0, 0.0, 1.0] }],
  ];

describe('posePath golden values', () => {
  test.each(GOLDEN)(
    'seed %i at t = %f gives the pose recorded when the path was written',
    (seed, t, expected) => {
      const pose = posePath(seed, t);
      expect(pose.x).toBeCloseTo(expected.x, 8);
      expect(pose.y).toBeCloseTo(expected.y, 8);
      expect(pose.z).toBeCloseTo(expected.z, 8);
      expect(pose.yaw).toBeCloseTo(expected.yaw, 8);
      for (const [i, value] of pose.spin.entries())
        expect(value).toBeCloseTo(expected.spin[i] as number, 8);
    },
  );

  test('starts with between two and a half and five and a half turns of spin', () => {
    for (const seed of [1, 7, 42, 424242, 65535, 4294967295, 1234567]) {
      const reference = posePath(seed, 0).spin;
      const axis = Math.hypot(reference[0], reference[1], reference[2]);
      const phase = (t: number) => {
        const [x, y, z, w] = posePath(seed, t).spin;
        const along = (x * reference[0] + y * reference[1] + z * reference[2]) / axis;
        return 2 * Math.atan2(along, w);
      };
      let angle = 0;
      let previous = phase(1);
      const steps = 8000;
      for (let step = steps - 1; step >= 0; step--) {
        const now = phase(step / steps);
        let delta = now - previous;
        while (delta > 2 * Math.PI) delta -= 4 * Math.PI;
        while (delta < -2 * Math.PI) delta += 4 * Math.PI;
        angle += delta;
        previous = now;
      }
      const turns = Math.abs(angle) / (2 * Math.PI);
      expect(turns).toBeGreaterThanOrEqual(2.5);
      expect(turns).toBeLessThanOrEqual(5.5);
    }
  });
});

describe('posePath at the middle of a draw', () => {
  test('comes in from the right when the side draw falls exactly on one half', () => {
    expect(posePath(241, 0).x).toBeCloseTo(0.92, 12);
  });

  test('turns the positive way when the direction draw falls exactly on one half', () => {
    const spin = posePath(602, 0).spin;
    const expected = [0.028237070905, -0.021942182487, 0.087049314128, 0.995561964603];
    for (const [i, value] of expected.entries()) expect(spin[i]).toBeCloseTo(value, 9);
  });
});
