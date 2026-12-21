/** One shape of a drawing, ready to paint: the path in the units of the drawing and how it is filled and stroked. */
export type Shape = {
  d: string;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  opacity: number;
  dash: number[];
  cap: 'butt' | 'round';
  dx: number;
  dy: number;
};

/** The top-down drawing of a prop: its view box and its shapes, back to front. */
export type Drawing = { x: number; y: number; width: number; height: number; shapes: Shape[] };

type Style = Record<string, string | undefined>;

const INHERITED = [
  'fill',
  'stroke',
  'stroke-width',
  'opacity',
  'stroke-dasharray',
  'stroke-linecap',
];
const TAG = /<(\/?)(svg|g|rect|circle|ellipse|path)\b([^>]*?)\/?>/g;
const ATTRIBUTE = /([\w-]+)="([^"]*)"/g;

const attributesOf = (text: string): Style =>
  Object.fromEntries([...text.matchAll(ATTRIBUTE)].map((match) => [match[1], match[2]]));

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;

/** The path of a rectangle with rounded corners; a radius of 0 gives square ones. */
const rectangle = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
  `h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;

function pathOf(tag: string, a: Style): string {
  const n = (name: string) => Number(a[name] ?? 0);
  if (tag === 'rect') return rectangle(n('x'), n('y'), n('width'), n('height'), n('rx'));
  if (tag === 'circle') return ellipse(n('cx'), n('cy'), n('r'), n('r'));
  if (tag === 'ellipse') return ellipse(n('cx'), n('cy'), n('rx'), n('ry'));
  return a.d ?? '';
}

const paintOf = (value: string | undefined, fallback: string | null) =>
  value === undefined ? fallback : value === 'none' ? null : value;

function shapeOf(tag: string, own: Style, style: Style): Shape {
  const shift = own.transform?.match(/translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/);
  return {
    d: pathOf(tag, own),
    fill: paintOf(style.fill, '#000'),
    stroke: paintOf(style.stroke, null),
    strokeWidth: Number(style['stroke-width'] ?? 1),
    opacity: Number(style.opacity ?? 1),
    dash: (style['stroke-dasharray'] ?? '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number),
    cap: style['stroke-linecap'] === 'round' ? 'round' : 'butt',
    dx: Number(shift?.[1] ?? 0),
    dy: Number(shift?.[2] ?? 0),
  };
}

/**
 * Reads the svg of a prop: the view box and the rectangles, circles, ellipses and paths in it, with the
 * fill, stroke, opacity and dashes that groups pass down to them and a translate of their own.
 */
export function parseDrawing(svg: string): Drawing {
  const shapes: Shape[] = [];
  const styles: Style[] = [{}];
  let box = [0, 0, 0, 0];
  for (const [, closing, tag, text] of svg.matchAll(TAG)) {
    if (closing) {
      if (tag === 'g') styles.pop();
      continue;
    }
    const own = attributesOf(text as string);
    if (tag === 'svg') {
      box = (own.viewBox as string).split(/\s+/).map(Number);
      continue;
    }
    const style = { ...styles[styles.length - 1] };
    for (const name of INHERITED) style[name] = own[name] ?? style[name];
    if (tag === 'g') styles.push(style);
    else shapes.push(shapeOf(tag as string, own, style));
  }
  const [x, y, width, height] = box as [number, number, number, number];
  return { x, y, width, height, shapes };
}
