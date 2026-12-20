import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { NearDoor } from '../../../src/application/board/table/nearDoors';
import { PieceOverlay } from '../../../src/ui/board/PieceOverlay';
import type { Carry } from '../../../src/ui/board/useTableControl';
import { boardToken } from '../../server/board/boardFixtures';

afterEach(cleanup);

const view = { cellPx: 40, x: 10, y: 20 };
const screen = { width: 800, height: 600 };
const none = {
  unit: 'ft' as const,
  view,
  screen,
  mapWidth: 8,
  selected: null,
  inTurn: [],
  doors: [],
  carry: null,
  sent: null,
  placing: null,
  scripted: [],
  secrets: [],
  chosen: [],
  marquee: null,
  landing: [],
  fog: { mode: 'cover' as const, marked: [], under: [] },
  route: null,
  area: null,
  hp: [],
  bars: [],
  conditions: [],
};

const show = (over: Partial<Parameters<typeof PieceOverlay>[0]> = {}) =>
  render(<PieceOverlay {...none} {...over} />).container.querySelector('svg') as SVGElement;

const attrs = (element: Element | null, names: string[]) =>
  Object.fromEntries(names.map((name) => [name, element?.getAttribute(name)]));

const carryOf = (plan: Carry['plan'], size = 1): Carry => ({
  token: boardToken({ x: 1, y: 2, size }),
  version: 7,
  grip: { x: 0, y: 0 },
  goal: { x: 3, y: 2 },
  plan,
});

describe('the area being placed', () => {
  const boxes = (svg: SVGElement, selector: string) =>
    [...svg.querySelectorAll(selector)].map((rect) => attrs(rect, ['x', 'y', 'width', 'height']));

  test('boxes each cell it covers and the cell of the cursor', () => {
    const svg = show({
      area: {
        cells: [
          { x: 1, y: 2 },
          { x: 2, y: 2 },
        ],
        at: { x: 3, y: 4 },
        origin: null,
      },
    });
    expect(boxes(svg, '.piece-area-cell')).toStrictEqual([
      { x: '50', y: '100', width: '40', height: '40' },
      { x: '90', y: '100', width: '40', height: '40' },
    ]);
    expect(boxes(svg, '.piece-route-cursor')).toStrictEqual([
      { x: '130', y: '180', width: '40', height: '40' },
    ]);
    expect(svg.querySelector('.piece-area-origin')).toBeNull();
  });

  test('marks the cell it starts on when it has one', () => {
    const svg = show({ area: { cells: [], at: { x: 3, y: 4 }, origin: { x: 0, y: 1 } } });
    expect(boxes(svg, '.piece-area-origin')).toStrictEqual([
      { x: '10', y: '60', width: '40', height: '40' },
    ]);
  });

  test('is not drawn when none is being placed', () => {
    const svg = show();
    expect(svg.querySelector('.piece-area')).toBeNull();
  });
});

describe('the fog brush over the map', () => {
  const rects = (svg: SVGElement, selector: string) =>
    [...svg.querySelectorAll(selector)].map((rect) =>
      attrs(rect, ['x', 'y', 'width', 'height', 'data-mode']),
    );

  test('boxes the marked cells and the cells under the brush, each in the mode of the brush', () => {
    const svg = show({
      fog: {
        mode: 'reveal',
        marked: [{ x: 1, y: 2 }],
        under: [
          { x: 3, y: 0 },
          { x: 4, y: 0 },
        ],
      },
    });
    expect(rects(svg, '.piece-fog-marked')).toStrictEqual([
      { x: '50', y: '100', width: '40', height: '40', 'data-mode': 'reveal' },
    ]);
    expect(rects(svg, '.piece-fog-under')).toStrictEqual([
      { x: '130', y: '20', width: '40', height: '40', 'data-mode': 'reveal' },
      { x: '170', y: '20', width: '40', height: '40', 'data-mode': 'reveal' },
    ]);
  });

  test('says cover when it covers', () => {
    const svg = show({ fog: { mode: 'cover', marked: [{ x: 0, y: 0 }], under: [] } });
    expect(svg.querySelector('.piece-fog-marked')?.getAttribute('data-mode')).toBe('cover');
  });
});

describe('what is drawn over the map', () => {
  test('is hidden from assistive technology and draws nothing with nothing to show', () => {
    const svg = show();
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.children).toHaveLength(0);
  });

  test('marks a background character with a bubble on the corner of its cell', () => {
    const bubble = show({ scripted: [{ id: 't1', x: 2, y: 1, size: 1 }] }).querySelector(
      '.piece-scripted',
    );
    expect(bubble?.getAttribute('transform')).toBe('translate(98, 68)');
    expect(bubble?.querySelector('circle')?.getAttribute('r')).toBe('8');
  });

  test('keeps the bubble between 6 and 10 pixels, whatever the zoom', () => {
    const radius = (cellPx: number) =>
      show({ view: { cellPx, x: 0, y: 0 }, scripted: [{ id: 't1', x: 0, y: 0, size: 1 }] })
        .querySelector('circle')
        ?.getAttribute('r');
    expect(radius(10)).toBe('6');
    expect(radius(100)).toBe('10');
  });

  test('the chosen token is boxed over its whole footprint', () => {
    const box = show({ selected: { x: 1, y: 2, size: 2 } }).querySelector('.piece-selected');
    expect(attrs(box, ['x', 'y', 'width', 'height'])).toStrictEqual({
      x: '50',
      y: '100',
      width: '80',
      height: '80',
    });
  });

  test('a door is a line along its edge', () => {
    const doors: NearDoor[] = [
      {
        edge: { axis: 'horizontal', index: 2 * 8 + 3 },
        state: 'closed',
        side: 'up',
        secret: false,
      },
      { edge: { axis: 'vertical', index: 1 * 9 + 4 }, state: 'open', side: 'left', secret: false },
    ];
    const lines = show({ doors }).querySelectorAll('.piece-door');
    expect(lines).toHaveLength(2);
    expect(lines[0]?.getAttribute('data-edge')).toBe('horizontal-19');
    expect(lines[1]?.getAttribute('data-edge')).toBe('vertical-13');
    expect(attrs(lines[0] ?? null, ['x1', 'y1', 'x2', 'y2'])).toStrictEqual({
      x1: '130',
      y1: '100',
      x2: '170',
      y2: '100',
    });
    expect(attrs(lines[1] ?? null, ['x1', 'y1', 'x2', 'y2'])).toStrictEqual({
      x1: '170',
      y1: '60',
      x2: '170',
      y2: '100',
    });
  });

  test('a token waiting for the server is a dimmed disc with its initial and name at its goal', () => {
    const sent = { token: boardToken({ size: 2, label: 'Aldara' }), goal: { x: 4, y: 1 } };
    const svg = show({ sent });
    expect(attrs(svg.querySelector('.piece-sent circle'), ['cx', 'cy', 'r'])).toStrictEqual({
      cx: '210',
      cy: '100',
      r: '33.6',
    });
    const initial = svg.querySelector('.piece-sent-initial');
    expect(initial?.textContent).toBe('A');
    expect(attrs(initial, ['x', 'y'])).toStrictEqual({ x: '210', y: '100' });
    const name = svg.querySelector('.piece-sent-name');
    expect(name?.textContent).toBe('Aldara');
    expect(attrs(name, ['x', 'y'])).toStrictEqual({ x: '210', y: '154' });
  });

  test('the initial of a name that starts with a lower case letter is a capital', () => {
    const sent = { token: boardToken({ label: 'ñandú' }), goal: { x: 0, y: 0 } };
    expect(show({ sent }).querySelector('.piece-sent-initial')?.textContent).toBe('Ñ');
  });
});

describe('the token in hand', () => {
  test('a walk shows its route through the middle of the cells, the shadow and the cost', () => {
    const plan: Carry['plan'] = {
      kind: 'go',
      path: [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
      cost: 10,
    };
    const svg = show({ carry: carryOf(plan) });
    expect(svg.querySelector('.piece-carry')?.getAttribute('data-kind')).toBe('go');
    expect(svg.querySelector('.piece-route')?.getAttribute('points')).toBe(
      '70,120 110,120 150,120',
    );
    expect(attrs(svg.querySelector('.piece-shadow'), ['x', 'y', 'width', 'height'])).toStrictEqual({
      x: '130',
      y: '100',
      width: '40',
      height: '40',
    });
    expect(svg.querySelector('.piece-cost text')?.textContent).toBe('10 pies');
    expect(
      attrs(svg.querySelector('.piece-cost-box'), ['x', 'y', 'width', 'height']),
    ).toStrictEqual({
      x: '130',
      y: '70',
      width: '72',
      height: '24',
    });
    expect(attrs(svg.querySelector('.piece-cost text'), ['x', 'y'])).toStrictEqual({
      x: '138',
      y: '86.32',
    });
  });

  test('the route has a light halo under it', () => {
    const plan: Carry['plan'] = { kind: 'go', path: [{ x: 2, y: 2 }], cost: 5 };
    const svg = show({ carry: carryOf(plan) });
    expect(svg.querySelector('.piece-route-halo')?.getAttribute('points')).toBe(
      svg.querySelector('.piece-route')?.getAttribute('points'),
    );
  });

  test('the cost stays inside a small screen, by its goal', () => {
    const plan: Carry['plan'] = { kind: 'go', path: [{ x: 3, y: 2 }], cost: 10 };
    const svg = show({ carry: carryOf(plan), screen: { width: 200, height: 120 } });
    expect(attrs(svg.querySelector('.piece-cost-box'), ['x', 'y'])).toStrictEqual({
      x: '122',
      y: '70',
    });
  });

  test('a big token has its route from the middle of its footprint, and the cost at its far corner', () => {
    const plan: Carry['plan'] = { kind: 'go', path: [{ x: 3, y: 2 }], cost: 5 };
    const svg = show({ carry: carryOf(plan, 2) });
    expect(svg.querySelector('.piece-route')?.getAttribute('points')).toBe('90,140 170,140');
    expect(attrs(svg.querySelector('.piece-shadow'), ['width', 'height'])).toStrictEqual({
      width: '80',
      height: '80',
    });
    expect(attrs(svg.querySelector('.piece-cost-box'), ['x', 'y', 'width'])).toStrictEqual({
      x: '130',
      y: '70',
      width: '64',
    });
  });

  test('the cost is said in the unit of the table', () => {
    const plan: Carry['plan'] = { kind: 'go', path: [{ x: 3, y: 2 }], cost: 10 };
    expect(
      show({ carry: carryOf(plan), unit: 'm' }).querySelector('.piece-cost text')?.textContent,
    ).toBe('3 m');
    const far: Carry['plan'] = { kind: 'far', path: [{ x: 3, y: 2 }], cost: 35 };
    expect(
      show({ carry: carryOf(far), unit: 'm' }).querySelector('.piece-cost text')?.textContent,
    ).toBe('10,5 m: no te llega');
  });

  test('a walk that is too long says so', () => {
    const plan: Carry['plan'] = { kind: 'far', path: [{ x: 3, y: 2 }], cost: 40 };
    const svg = show({ carry: carryOf(plan) });
    expect(svg.querySelector('.piece-carry')?.getAttribute('data-kind')).toBe('far');
    expect(svg.querySelector('.piece-cost text')?.textContent).toBe('40 pies: no te llega');
    expect(svg.querySelector('.piece-cost-box')?.getAttribute('width')).toBe('176');
  });

  test.each([{ kind: 'blocked' }, { kind: 'stay' }] as const)('%o has only the shadow', (plan) => {
    const svg = show({ carry: carryOf(plan) });
    expect(svg.querySelector('.piece-carry')?.getAttribute('data-kind')).toBe(plan.kind);
    expect(svg.querySelector('.piece-shadow')).toBeTruthy();
    expect(svg.querySelector('.piece-route')).toBeNull();
    expect(svg.querySelector('.piece-route-halo')).toBeNull();
    expect(svg.querySelector('.piece-cost')).toBeNull();
  });
});

describe('a piece being placed', () => {
  test('is outlined over the cell it would take, as big as the piece', () => {
    const box = show({
      placing: {
        piece: { label: 'Ogro', side: 'foe', category: 'large', ownerId: null, characterId: null },
        cell: { x: 2, y: 1 },
      },
    }).querySelector('.piece-placing');
    expect(attrs(box, ['x', 'y', 'width', 'height'])).toStrictEqual({
      x: '90',
      y: '60',
      width: '80',
      height: '80',
    });
  });
});

describe('what is drawn for a group of tokens', () => {
  test('every chosen token is boxed over its whole footprint', () => {
    const boxes = show({
      chosen: [
        { id: 'c1', x: 1, y: 2, size: 2 },
        { id: 'c2', x: 4, y: 0, size: 1 },
      ],
    }).querySelectorAll('.piece-chosen');
    expect([...boxes].map((box) => attrs(box, ['x', 'y', 'width', 'height']))).toStrictEqual([
      { x: '50', y: '100', width: '80', height: '80' },
      { x: '170', y: '20', width: '40', height: '40' },
    ]);
  });

  test('what only the game master knows is dotted over the whole footprint', () => {
    const marks = show({
      secrets: [{ id: 's1', kind: 'copy', x: 2, y: 1, size: 2 }],
    }).querySelectorAll('.piece-secret');
    expect([...marks].map((mark) => attrs(mark, ['x', 'y', 'width', 'height']))).toStrictEqual([
      { x: '90', y: '60', width: '80', height: '80' },
    ]);
  });

  test('the box being drawn is where the screen says, with its size', () => {
    const box = show({ marquee: { x: 30, y: 40, width: 120, height: 90 } }).querySelector(
      '.piece-marquee',
    );
    expect(attrs(box, ['x', 'y', 'width', 'height'])).toStrictEqual({
      x: '30',
      y: '40',
      width: '120',
      height: '90',
    });
  });

  test('the tokens being pasted are drawn where they would land, those that moved set apart', () => {
    const marks = show({
      landing: [
        { x: 2, y: 3, size: 1, moved: false },
        { x: 5, y: 1, size: 2, moved: true },
      ],
    }).querySelectorAll('.piece-pasting');
    expect(
      [...marks].map((mark) => ({
        ...attrs(mark, ['x', 'y', 'width', 'height']),
        moved: mark.getAttribute('data-moved'),
      })),
    ).toStrictEqual([
      { x: '90', y: '140', width: '40', height: '40', moved: null },
      { x: '210', y: '60', width: '80', height: '80', moved: 'true' },
    ]);
  });
});

describe('the bars of a token', () => {
  const bar = (place: number, over = {}) => ({
    place,
    color: '#c93c3c',
    ink: '#ffffff',
    left: 0.4,
    extra: 0.2,
    numbers: '6/10 (+2)',
    text: 'Fuerza 6/10 (+2)',
    ...over,
  });
  const mark = (over = {}) => ({
    id: 't1',
    x: 1,
    y: 1,
    size: 1,
    aboveHp: false,
    bars: [bar(0)],
    ...over,
  });
  const rect = (svg: SVGElement, selector: string) =>
    attrs(svg.querySelector(selector), ['x', 'y', 'width', 'height']);

  test('are as long as what they hold, the extra after what is left, with their numbers where there is room', () => {
    const svg = show({ bars: [mark()], view: { ...none.view, cellPx: 40 } });
    const track = rect(svg, '.piece-bar-track');
    const fill = rect(svg, '.piece-bar-fill');
    const extra = rect(svg, '.piece-bar-extra');
    expect(Number(fill.width)).toBeCloseTo(Number(track.width) * 0.4);
    expect(Number(extra.width)).toBeCloseTo(Number(track.width) * 0.2);
    expect(Number(extra.x)).toBeCloseTo(Number(fill.x) + Number(fill.width));
    expect(svg.querySelector('.piece-bar-numbers')?.textContent).toBe('6/10 (+2)');
    expect(svg.querySelector('.piece-bar-numbers')?.getAttribute('stroke')).toBe('#000000');
  });

  test('have no numbers on a token too small for them, and no extra stretch when there is none', () => {
    const svg = show({
      bars: [mark({ bars: [bar(0, { extra: 0, ink: '#000000' })] })],
      view: { ...none.view, cellPx: 20 },
    });
    expect(svg.querySelector('.piece-bar-numbers')).toBeNull();
    expect(svg.querySelector('.piece-bar-extra')).toBeNull();
  });

  test('stack upwards, and rise over the hit points bar when the token has one', () => {
    const two = [bar(0), bar(1)];
    const low = show({ bars: [mark({ bars: two })] });
    const [first, second] = [...low.querySelectorAll('.piece-bar-track')].map((track) =>
      Number(track.getAttribute('y')),
    );
    expect(second).toBeLessThan(first as number);
    const high = show({ bars: [mark({ bars: two, aboveHp: true })] });
    expect(Number(high.querySelector('.piece-bar-track')?.getAttribute('y'))).toBeLessThan(
      first as number,
    );
  });

  test('rise further over the hit points when their word is written', () => {
    const rise = (cellPx: number) => {
      const view = { ...none.view, cellPx };
      const plain = show({ bars: [mark()], view });
      const lifted = show({ bars: [mark({ aboveHp: true })], view });
      return (
        Number(plain.querySelector('.piece-bar-track')?.getAttribute('y')) -
        Number(lifted.querySelector('.piece-bar-track')?.getAttribute('y'))
      );
    };
    expect(rise(40)).toBeGreaterThan(rise(20) + 10);
  });
});
