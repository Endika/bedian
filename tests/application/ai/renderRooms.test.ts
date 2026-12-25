import { describe, expect, test } from 'vitest';
import { describeRooms, MAX_SCENE_ROOMS, roomLabel } from '../../../src/application/ai/renderRooms';

const map = { width: 10 };
/** Two rooms on a map ten cells wide: one of 2x2 at the corner and one that spans 5-6, 1-3. */
const nave = { name: 'Nave', cells: [0, 1, 10, 11] };
const crypt = { name: 'Cripta "vieja"', cells: [15, 16, 25, 35] };
const knows =
  (...cells: number[]) =>
  (index: number) =>
    cells.includes(index);

describe('describing the rooms', () => {
  test('tells where each seen room lies and where the party is', () => {
    const party = [
      { x: 9, y: 9 },
      { x: 5, y: 1 },
    ];
    expect(describeRooms(map, [nave, crypt], party, () => true).split('\n')).toStrictEqual([
      'Rooms the party has seen (name, columns and rows it spans):',
      '- "Nave" columns 0-1, rows 0-1',
      '- "Cripta \\"vieja\\"" columns 5-6, rows 1-3, the party is here',
    ]);
  });

  test('leaves out the rooms nobody has seen, and says nothing when there are none', () => {
    const text = describeRooms(map, [nave, crypt], [], knows(11));
    expect(text).toContain('Nave');
    expect(text).not.toContain('Cripta');
    expect(describeRooms(map, [nave, crypt], [], knows())).toBe('');
  });

  test('keeps to the most', () => {
    const many = Array.from({ length: MAX_SCENE_ROOMS + 2 }, (_, x) => ({
      name: `Sala ${x}`,
      cells: [x],
    }));
    expect(describeRooms(map, many, [], () => true).split('\n')).toHaveLength(MAX_SCENE_ROOMS + 1);
  });
});

describe('the room at a side of a door', () => {
  test('goes by its name, marked while the party has seen nothing of it', () => {
    expect(roomLabel([nave, crypt], 25, knows(15))).toBe('"Cripta \\"vieja\\""');
    expect(roomLabel([nave, crypt], 10, knows(15))).toBe('"Nave" (unseen)');
    expect(roomLabel([nave, crypt], 99, knows(15))).toBe('no named room');
  });
});
