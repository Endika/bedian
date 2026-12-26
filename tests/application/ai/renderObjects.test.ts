import { describe, expect, test } from 'vitest';
import { MAX_SCENE_PROPS } from '../../../src/application/ai/renderObjects';
import { renderScene } from '../../../src/application/ai/renderScene';
import type { PlacedProp } from '../../../src/domain/board/GridMap';
import { PROP_CATALOG } from '../../../src/domain/board/propCatalog';
import { baseInput, full, token } from './contextFixtures';

describe('the objects of the scene', () => {
  const prop = (over: Partial<PlacedProp> = {}): PlacedProp => ({
    id: 'p-1',
    propId: 'sarcophagus',
    x: 4,
    y: 3,
    rotation: 0,
    ...over,
  });
  const lines = (props: readonly PlacedProp[], tokens = [token({})]) =>
    renderScene({ ...baseInput().scene, tokens, props }, full.monsters, 'm').split('\n');
  const objects = (props: readonly PlacedProp[], tokens = [token({})]) => {
    const all = lines(props, tokens);
    const at = all.findIndex((line) => line.startsWith('Objects in sight'));
    return at < 0 ? [] : all.slice(at);
  };

  test('are written with their id, name, cell, size, cover and what they block', () => {
    expect(objects([prop()])).toStrictEqual([
      'Objects in sight (id, name, column and row of the top left cell, size, cover, what it blocks):',
      '- p-1 "Sarcófago" at 4,3, 1x2, half cover (+2), blocks movement',
    ]);
  });

  test('say each kind of cover, and what blocks', () => {
    expect(objects([prop({ propId: 'column' })])[1]).toContain(
      'three-quarters cover (+5), blocks movement',
    );
    expect(objects([prop({ propId: 'rug' })])[1]).toMatch(/, 2x3, no cover$/);
    expect(objects([prop({ propId: 'statue' })])[1]).toMatch(/cover/);
  });

  test('say when an object blocks sight as well as movement', () => {
    const blocking = PROP_CATALOG.find((definition) => definition.blocksSight);
    const found = objects([prop({ propId: blocking?.id ?? 'column' })])[1] as string;
    expect(found).toContain(
      blocking?.blocksSight ? 'blocks movement and sight' : 'blocks movement',
    );
  });

  test('are not written when there are none, or none that exist', () => {
    expect(objects([])).toStrictEqual([]);
    expect(objects([prop({ propId: 'spaceship' })])).toStrictEqual([]);
    expect(renderScene(baseInput().scene, full.monsters, 'm')).not.toContain('Objects in sight');
  });

  test('are the nearest to the party when there are more than the most, and the heading says so', () => {
    const many = Array.from({ length: MAX_SCENE_PROPS + 5 }, (_, n) =>
      prop({ id: `p-${n}`, propId: 'chest', x: n, y: 0 }),
    );
    const found = objects(many, [token({ x: 0, y: 0 })]);
    expect(found).toHaveLength(MAX_SCENE_PROPS + 1);
    expect(found[0]).toContain(
      `, the ${MAX_SCENE_PROPS} nearest to the party of ${MAX_SCENE_PROPS + 5}):`,
    );
    expect(found.at(-1)).toContain(`p-${MAX_SCENE_PROPS - 1} `);
    expect(found.some((line) => line.includes(` p-${MAX_SCENE_PROPS} `))).toBe(false);
  });

  const chest = (id: string, x: number, y: number) => prop({ id, propId: 'chest', x, y });
  const around = (x: number, y: number, reach: number) =>
    Array.from({ length: (2 * reach + 1) ** 2 }, (_, n) =>
      chest(
        `near-${x}-${y}-${n}`,
        x - reach + (n % (2 * reach + 1)),
        y - reach + Math.floor(n / (2 * reach + 1)),
      ),
    );
  const idsOf = (props: readonly PlacedProp[], tokens: ReturnType<typeof token>[]) =>
    objects(props, tokens)
      .slice(1)
      .map((line) => line.split(' ')[1]);

  test('are chosen by the distance to the nearest of the party, not to the farthest', () => {
    const party = [token({ id: 'a', x: 10, y: 10 }), token({ id: 'b', x: 200, y: 200 })];
    const beside = Array.from({ length: 5 }, (_, n) => chest(`beside-${n}`, 200 + n, 200));
    const lost = Array.from({ length: 5 }, (_, n) => chest(`lost-${n}`, 105, 105 + n));
    const ids = idsOf([...around(10, 10, 2), ...beside, ...lost], party);
    for (let n = 0; n < 5; n++) expect(ids).toContain(`beside-${n}`);
    expect(ids.some((id) => id?.startsWith('lost'))).toBe(false);
  });

  test('break a tie of distance and row by column, whichever side is left out', () => {
    const edge = [
      chest('e-13-10', 13, 10),
      chest('e-8-7', 8, 7),
      chest('e-9-7', 9, 7),
      chest('e-10-7', 10, 7),
      chest('e-12-7', 12, 7),
      chest('e-7-10', 7, 10),
    ];
    const ids = idsOf([...around(10, 10, 2), ...edge], [token({ x: 10, y: 10 })]);
    expect(ids).toHaveLength(MAX_SCENE_PROPS);
    expect(ids).toContain('e-7-10');
    expect(ids).not.toContain('e-13-10');
  });

  test('are written by column within a row, from whichever order they come', () => {
    const row = [chest('c-1', 1, 4), chest('c-3', 3, 4), chest('c-5', 5, 4), chest('c-7', 7, 4)];
    expect(idsOf(row, [token({})])).toStrictEqual(['c-1', 'c-3', 'c-5', 'c-7']);
    expect(idsOf([...row].reverse(), [token({})])).toStrictEqual(['c-1', 'c-3', 'c-5', 'c-7']);
    expect(idsOf([row[2], row[0], row[3], row[1]] as typeof row, [token({})])).toStrictEqual([
      'c-1',
      'c-3',
      'c-5',
      'c-7',
    ]);
  });

  test('count only the party for the distance, and none at all falls back to position', () => {
    const foe = token({ id: 'f', side: 'foe', x: 29, y: 0 });
    const many = Array.from({ length: MAX_SCENE_PROPS + 1 }, (_, n) =>
      prop({ id: `p-${n}`, propId: 'chest', x: n, y: 0 }),
    );
    const found = objects(many, [foe]).join('\n');
    expect(found).toContain(' p-0 ');
    expect(found).not.toContain(` p-${MAX_SCENE_PROPS} `);
  });
});
