import { describe, expect, test } from 'vitest';
import { planScene } from '../../../src/application/effects/effectPlan';
import { scenesOf } from '../../../src/application/effects/scenes';
import { COMBAT_BODIES } from '../../../src/application/gamelog/combatEvents';
import type { GameEvent } from '../../../src/application/gamelog/GameEvent';
import { cellCode } from '../../../src/domain/board/areaCells';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { withEdge } from '../../domain/board/moveFixtures';
import { caster } from './caster';
import { bodyOf, ok } from './fight';
import { ARIA, BRAN, GM, GOB1, GOB2 } from './world';

const KEY = 'f0000000-0000-4000-8000-0000000000aa';
const AREA = { shape: 'sphere', x: 7, y: 3, feet: 15 };

type World = Awaited<ReturnType<typeof caster>>;
type Setup = (w: World) => void;
type Written = { kind: string; visibility: string; body: unknown };

/** Casts the same spell with the same key and dice, with an extra creature asked to save when `extra` is given. */
async function cast(extra: Setup | null) {
  const w = await caster();
  let map: GridMap = { ...w.boards.board.map, fog: true, ambientLight: 'bright' };
  // Through the gap at row 4 the fire spills over cells the group does not see from where it stands.
  for (const y of [0, 1, 2, 3, 5, 6, 7]) {
    map = withEdge(map, { x: 7, y }, { x: 8, y }, { kind: 'wall' });
  }
  w.boards.board.map = map;
  Object.assign(w.token(GOB2), { x: 9, y: 3, visibleToParty: false });
  extra?.(w);
  w.roll(10, 5, 5);
  const targets = extra === null ? [ARIA] : [ARIA, GOB2];
  ok(
    await w.act(
      GM,
      { kind: 'save', targetIds: targets, source: { entry: 'Llamarada' }, area: AREA },
      { key: KEY, tokenId: GOB1 },
    ),
  );
  return w;
}

const asEvents = (lines: readonly Written[]): GameEvent[] =>
  lines.map(({ kind, visibility, body }, index) => ({
    seq: index + 1,
    actor: { kind: 'ai_gm' },
    visibility: visibility as 'all' | 'gm',
    createdAt: '2027-01-01T00:00:00Z',
    content: (COMBAT_BODIES[kind] as (value: unknown) => GameEvent['content'])(body),
  }));

const groupLines = (lines: readonly Written[]) =>
  lines.filter(({ visibility }) => visibility !== 'gm');
const areas = (lines: readonly Written[]) => lines.filter(({ kind }) => kind === 'combat_area');
const names = (lines: readonly Written[]) =>
  lines.filter(({ body }) => (bodyOf({ body }) as { who?: unknown }).who !== null);

const PLACED = [
  { id: ARIA, x: 1, y: 1, size: 1 },
  { id: GOB1, x: 2, y: 1, size: 1 },
  { id: BRAN, x: 0, y: 1, size: 1 },
];
const frame = {
  tokens: PLACED,
  fog: null,
  whole: false,
  bounds: { width: 40, height: 8 },
};

const drawing = (lines: readonly Written[]) =>
  scenesOf(asEvents(groupLines(lines)), false).map((scene) =>
    planScene(scene, frame, { calm: false, short: false }),
  );

describe('the same spell with and without a creature the group does not see', () => {
  const unseenBehindTheWall = null;
  const behindTheWall: Setup = () => undefined;
  const hiddenInPlainSight: Setup = (w) => {
    Object.assign(w.token(GOB2), { x: 6, y: 3, hidden: true, visibleToParty: false });
  };

  test.each([['behind a wall', behindTheWall]] as const)(
    'tells the group the same area %s',
    async (_where, extra) => {
      const without = await cast(unseenBehindTheWall);
      const withOne = await cast(extra);
      const before = areas(without.lines());
      const after = areas(withOne.lines());
      expect(before).toHaveLength(2);
      expect(after).toStrictEqual(before);
      expect(groupLines(after)).toHaveLength(1);
    },
  );

  test.each([['hidden in a cell the group sees', hiddenInPlainSight]] as const)(
    'draws the same for the group %s',
    async (_where, extra) => {
      const without = await cast(unseenBehindTheWall);
      const withOne = await cast(extra);
      const before = drawing(without.lines());
      expect(before.length).toBeGreaterThan(0);
      expect(before[0]).toMatchObject({ kind: 'area', blast: { kind: 'cells' } });
      expect(drawing(withOne.lines())).toStrictEqual(before);
    },
  );

  test('adds to what the group reads only lines that name nobody', async () => {
    const without = await cast(unseenBehindTheWall);
    const withOne = await cast(hiddenInPlainSight);
    expect(groupLines(withOne.lines()).length).toBeGreaterThan(groupLines(without.lines()).length);
    expect(names(groupLines(withOne.lines()))).toStrictEqual(names(groupLines(without.lines())));
  });

  test('leaves the unseen creature out of the cells of the group, and tells the whole to the game master', async () => {
    const w = await cast(null);
    const [gm, all] = areas(w.lines()).map(({ body }) => bodyOf({ body }).cells as number[]);
    expect(gm?.length).toBeGreaterThan(all?.length ?? 0);
    expect(all).not.toContain(cellCode({ x: 9, y: 3 }));
    expect(gm?.some((cell) => cell % 60 >= 8)).toBe(true);
  });
});
