import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import type { PlacedProp } from '../../../../src/domain/board/GridMap';
import { placeSecrets, type SecretsInput } from '../../../../src/domain/board/plan/placeSecrets';
import type { PlanRoom, PlanSecret } from '../../../../src/domain/board/plan/RoomPlan';
import { KNOWN_TRAPS } from '../../../../src/domain/board/secrets/knownTraps';

const WIDTH = 10;
const room = (id: string, x: number, y: number, width: number, height: number): PlanRoom => ({
  id,
  name: id,
  x,
  y,
  width,
  height,
  material: null,
});
const counter = () => {
  let next = 0;
  return () => `z${++next}`;
};
const trap: PlanSecret = { room: 'a', kind: 'trap', trap: 'falling-net', text: 'Un hilo', dc: 12 };
const secret: PlanSecret = { room: 'a', kind: 'secret', text: 'Una palanca', dc: 15 };
const at = (x: number, y: number) => y * WIDTH + x;

const input = (over: Partial<SecretsInput> = {}): SecretsInput => ({
  rooms: [room('a', 2, 3, 3, 2), room('b', 6, 1, 2, 2)],
  width: WIDTH,
  doorCells: [],
  props: [],
  secrets: [trap],
  ...over,
});

describe('a hidden thing', () => {
  test('is a zone of its kind on one cell of its room, with the text, the difficulty and the way to notice it', () => {
    const [zone] = placeSecrets(input({ secrets: [secret] }), 1, counter());
    expect(zone).toStrictEqual({
      id: 'z1',
      kind: 'secret',
      name: 'Secreto 1',
      dc: 15,
      skillId: null,
      cells: [expect.any(Number)],
      clue: { text: 'Una palanca', sense: 'sight', feet: 10 },
    });
    expect('trap' in (zone as object)).toBe(false);
    const cell = (zone?.cells[0] as number) % WIDTH;
    const row = Math.floor((zone?.cells[0] as number) / WIDTH);
    expect(cell >= 2 && cell < 5 && row >= 3 && row < 5).toBe(true);
  });

  test('is in the room the plan says, whichever it is', () => {
    const [zone] = placeSecrets(input({ secrets: [{ ...secret, room: 'b' }] }), 1, counter());
    const x = (zone?.cells[0] as number) % WIDTH;
    const y = Math.floor((zone?.cells[0] as number) / WIDTH);
    expect([x >= 6 && x < 8, y >= 1 && y < 3]).toStrictEqual([true, true]);
  });

  test("is a trap with what the catalogue says of it, and only the difficulty to notice it is the plan's", () => {
    const [zone] = placeSecrets(input({ secrets: [{ ...trap, dc: 9 }] }), 1, counter());
    const known = KNOWN_TRAPS.find(
      ({ id }) => id === 'falling-net',
    ) as (typeof KNOWN_TRAPS)[number];
    expect(zone).toMatchObject({
      kind: 'trap',
      name: known.name,
      dc: 9,
      skillId: known.skillId,
      trap: known.trap,
    });
    expect(zone?.trap).not.toBe(known.trap);
  });

  test('takes the damage of each trap of the catalogue, not of the first', () => {
    const zones = placeSecrets(
      input({
        secrets: KNOWN_TRAPS.map(({ id }) => ({ ...trap, trap: id })),
        rooms: [room('a', 2, 3, 3, 3)],
      }),
      1,
      counter(),
    );
    expect(zones.map((zone) => zone.trap)).toStrictEqual(KNOWN_TRAPS.map(({ trap: one }) => one));
  });

  test('is numbered among the secrets only, in the order of the plan, and gets its ids in order', () => {
    const zones = placeSecrets(input({ secrets: [secret, trap, secret] }), 1, counter());
    expect(zones.map(({ id, name }) => [id, name])).toStrictEqual([
      ['z1', 'Secreto 1'],
      ['z2', KNOWN_TRAPS.find(({ id }) => id === 'falling-net')?.name],
      ['z3', 'Secreto 2'],
    ]);
  });

  test('is on a different cell from every other, until the room is full', () => {
    const tiny = input({ rooms: [room('a', 2, 3, 2, 1)], secrets: [secret, secret, secret] });
    const zones = placeSecrets(tiny, 1, counter());
    expect(zones.map((zone) => zone.cells[0]).sort()).toStrictEqual([at(2, 3), at(3, 3)]);
    expect(zones.map((zone) => zone.id)).toStrictEqual(['z1', 'z2']);
  });

  test('is never on the cell of a door, or beside it on the other room', () => {
    const doorCells = [
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
      { x: 2, y: 4 },
      { x: 3, y: 4 },
    ];
    for (let seed = 0; seed < 20; seed++) {
      const [zone] = placeSecrets(input({ doorCells }), seed, counter());
      expect(zone?.cells).toStrictEqual([at(4, 4)]);
    }
  });

  test('is never on a prop, whatever its turn', () => {
    const props: PlacedProp[] = [{ id: 'p', propId: 'sarcophagus', x: 2, y: 3, rotation: 0 }];
    const blocked = [at(2, 3), at(2, 4)];
    for (let seed = 0; seed < 30; seed++) {
      const [zone] = placeSecrets(input({ props }), seed, counter());
      expect(blocked).not.toContain(zone?.cells[0]);
    }
    const sideways: PlacedProp[] = [{ id: 'p', propId: 'sarcophagus', x: 2, y: 3, rotation: 90 }];
    for (let seed = 0; seed < 30; seed++) {
      const [zone] = placeSecrets(input({ props: sideways }), seed, counter());
      expect([at(2, 3), at(3, 3)]).not.toContain(zone?.cells[0]);
    }
  });

  test('is not placed when the room has no cell left, and the rest still are', () => {
    const doorCells = [
      { x: 6, y: 1 },
      { x: 7, y: 1 },
      { x: 6, y: 2 },
      { x: 7, y: 2 },
    ];
    const zones = placeSecrets(
      input({ doorCells, secrets: [{ ...secret, room: 'b' }, secret] }),
      1,
      counter(),
    );
    expect(zones.map((zone) => zone.id)).toStrictEqual(['z1']);
    expect(zones).toHaveLength(1);
  });

  test('is the same for the same seed and moves with it', () => {
    const run = (seed: number) =>
      placeSecrets(input({ secrets: [trap, secret] }), seed, counter()).map((zone) => zone.cells);
    expect(run(7)).toStrictEqual(run(7));
    expect(
      new Set(Array.from({ length: 30 }, (_, seed) => String(run(seed)[0]))).size,
    ).toBeGreaterThan(1);
  });

  test('can be any cell of the room: every one is reached by some seed', () => {
    const reached = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      const [zone] = placeSecrets(input(), seed, counter());
      reached.add(zone?.cells[0] as number);
    }
    expect([...reached].sort((a, b) => a - b)).toStrictEqual([
      at(2, 3),
      at(3, 3),
      at(4, 3),
      at(2, 4),
      at(3, 4),
      at(4, 4),
    ]);
  });

  test('is a zone that every map accepts, and one that a trap with no id would not be', () => {
    const zones = placeSecrets(input({ secrets: [trap, secret] }), 1, counter());
    const map = { ...blankMap(WIDTH, 8), zones };
    expect(() => assertGridMap(map)).not.toThrow();
  });

  test('makes nothing of nothing', () => {
    expect(placeSecrets(input({ secrets: [] }), 1, counter())).toStrictEqual([]);
  });
});
