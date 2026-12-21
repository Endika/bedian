import { describe, expect, test } from 'vitest';
import { parseDrawing } from '../../../src/ui/maps/propDrawing';

const svg = (body: string, box = '10 20 100 50') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`;

describe('parseDrawing', () => {
  test('reads the view box', () => {
    expect(parseDrawing(svg('', '10 20 100 50'))).toStrictEqual({
      x: 10,
      y: 20,
      width: 100,
      height: 50,
      shapes: [],
    });
  });

  test('gives a shape black fill, no stroke and plain defaults when nothing says otherwise', () => {
    const [shape] = parseDrawing(svg('<path d="M0 0h5v5z"/>')).shapes;
    expect(shape).toStrictEqual({
      d: 'M0 0h5v5z',
      fill: '#000',
      stroke: null,
      strokeWidth: 1,
      opacity: 1,
      dash: [],
      cap: 'butt',
      dx: 0,
      dy: 0,
    });
  });

  test('reads the paint, stroke, opacity, dashes and cap of a shape, and none as no paint', () => {
    const [shape] = parseDrawing(
      svg(
        '<path d="M0 0" fill="none" stroke="#abc" stroke-width="3" opacity=".5" stroke-dasharray="2 3" stroke-linecap="round"/>',
      ),
    ).shapes;
    expect(shape).toMatchObject({
      fill: null,
      stroke: '#abc',
      strokeWidth: 3,
      opacity: 0.5,
      dash: [2, 3],
      cap: 'round',
    });
    expect(parseDrawing(svg('<path d="M0 0" stroke="none"/>')).shapes[0]?.stroke).toBeNull();
  });

  test('lets a group pass its paint down to the shapes in it, and a shape override it', () => {
    const { shapes } = parseDrawing(
      svg(
        '<g fill="#111" stroke="#222" stroke-width="2"><path d="M0 0"/><path d="M1 1" fill="#333"/></g><path d="M2 2"/>',
      ),
    );
    expect(shapes.map((shape) => [shape.fill, shape.stroke, shape.strokeWidth])).toStrictEqual([
      ['#111', '#222', 2],
      ['#333', '#222', 2],
      ['#000', null, 1],
    ]);
  });

  test('turns a rectangle, with or without round corners, into a closed path', () => {
    const { shapes } = parseDrawing(
      svg(
        '<rect x="1" y="2" width="10" height="6"/><rect x="1" y="2" width="10" height="6" rx="2"/>',
      ),
    );
    expect(shapes[0]?.d).toBe(
      'M1 2h10a0 0 0 0 1 0 0v6a0 0 0 0 1 0 0h-10a0 0 0 0 1 0 0v-6a0 0 0 0 1 0 0z',
    );
    expect(shapes[1]?.d).toBe(
      'M3 2h6a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-6a2 2 0 0 1 -2 -2v-2a2 2 0 0 1 2 -2z',
    );
  });

  test('turns a circle and an ellipse into two arcs', () => {
    const { shapes } = parseDrawing(
      svg('<circle cx="5" cy="6" r="2"/><ellipse cx="5" cy="6" rx="3" ry="1"/>'),
    );
    expect(shapes[0]?.d).toBe('M3 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0z');
    expect(shapes[1]?.d).toBe('M2 6a3 1 0 1 0 6 0a3 1 0 1 0 -6 0z');
  });

  test('reads the translate of a shape, and gives an empty path to one without a path', () => {
    const { shapes } = parseDrawing(
      svg('<path d="M0 0" transform="translate(3 -4)"/><path transform="translate(1.5,2)"/>'),
    );
    expect(shapes.map((shape) => [shape.d, shape.dx, shape.dy])).toStrictEqual([
      ['M0 0', 3, -4],
      ['', 1.5, 2],
    ]);
  });

  test('leaves out what it does not know', () => {
    expect(parseDrawing(svg('<text>hi</text><image href="x"/>')).shapes).toStrictEqual([]);
  });
});
