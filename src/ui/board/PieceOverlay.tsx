import type { Size, View } from '../../application/board/editor/viewport';
import type { BarMark } from '../../application/board/table/barMarks';
import { badgeLayout, type ConditionMark } from '../../application/board/table/conditionMarks';
import { edgeSegment } from '../../application/board/table/edgeSegment';
import { barFill, HP_STATE_LABELS, type HpMark } from '../../application/board/table/hitPointBars';
import { placeLabel } from '../../application/board/table/labelPlace';
import type { NearDoor } from '../../application/board/table/nearDoors';
import type { Placing } from '../../application/board/table/placement';
import { previewText } from '../../application/board/table/previewText';
import type { Cell } from '../../domain/board/edges';
import { FOOTPRINT_OF } from '../../domain/board/GridMap';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { Carry, Sent } from './useTableControl';

type Props = {
  view: View;
  screen: Size;
  unit: DistanceUnit;
  mapWidth: number;
  selected: { x: number; y: number; size: number } | null;
  /** The creatures whose turn it is in a combat, as far as the person sees them. */
  inTurn: readonly (Mark & { id: string })[];
  doors: readonly NearDoor[];
  carry: Carry | null;
  sent: Sent | null;
  placing: Placing | null;
  /** The background characters that carry a script: only the game master is shown them, as a hint. */
  scripted: readonly (Mark & { id: string })[];
  /** The tokens that are not what they seem to the group, which only the game master is shown. */
  secrets: readonly (Mark & { id: string; kind: string })[];
  /** The tokens chosen for a copy or a cut. */
  chosen: readonly (Mark & { id: string })[];
  /** The box being drawn to choose tokens, in screen pixels. */
  marquee: { x: number; y: number; width: number; height: number } | null;
  /** Where the tokens being pasted would land, and which of them are not where the formation has them. */
  landing: readonly (Mark & { moved: boolean })[];
  /** The fog brush: the cells marked by the stroke and those it would paint where it is. */
  fog: {
    mode: 'cover' | 'reveal';
    marked: readonly Cell[];
    under: readonly Cell[];
  };
  /** The route being marked for a patrol: its points in order, the cell of the keyboard cursor and the size of the patrol. */
  route: RouteMarks | null;
  /** The area being placed for a saving throw: the cells it would cover, the cell of the cursor and the one it starts on. */
  area: AreaMarks | null;
  /** The hit points to show, as far as the person may read them. */
  hp: readonly HpMark[];
  bars: readonly BarMark[];
  /** The conditions and the exhaustion to show, as far as the person may read them. */
  conditions: readonly ConditionMark[];
};

type Mark = { x: number; y: number; size: number };

/** The route being marked for a patrol. */
export type RouteMarks = { points: readonly Cell[]; at: Cell; size: number };

/** The area being placed for a saving throw. */
export type AreaMarks = { cells: readonly Cell[]; at: Cell; origin: Cell | null };

const LABEL_HEIGHT = 24;
const LABEL_PADDING = 8;
const CHAR_WIDTH = 8;

/** The screen point of a map point given in cells. */
const place = (view: View, x: number, y: number) => ({
  x: x * view.cellPx + view.x,
  y: y * view.cellPx + view.y,
});

const RING_GAP = 3;

/** The footprint of a token, grown by `gap` pixels on every side. */
const grown = (view: View, at: Cell, size: number, gap: number) => {
  const box = footprint(view, at, size);
  return {
    x: box.x - gap,
    y: box.y - gap,
    width: box.width + 2 * gap,
    height: box.height + 2 * gap,
  };
};

const footprint = (view: View, at: Cell, size: number) => ({
  ...place(view, at.x, at.y),
  width: size * view.cellPx,
  height: size * view.cellPx,
});

type Walk = { path: readonly Cell[] };

function Route({ view, from, size, walk }: { view: View; from: Cell; size: number; walk: Walk }) {
  const points = [from, ...walk.path]
    .map((cell) => place(view, cell.x + size / 2, cell.y + size / 2))
    .map(({ x, y }) => `${x},${y}`)
    .join(' ');
  return (
    <>
      <polyline class="piece-route-halo" points={points} />
      <polyline class="piece-route" points={points} />
    </>
  );
}

function Cost({
  view,
  screen,
  goal,
  size,
  text,
}: {
  view: View;
  screen: Size;
  goal: Cell;
  size: number;
  text: string;
}) {
  const width = text.length * CHAR_WIDTH + 2 * LABEL_PADDING;
  const at = placeLabel(footprint(view, goal, size), { width, height: LABEL_HEIGHT }, screen);
  return (
    <g class="piece-cost">
      <rect class="piece-cost-box" x={at.x} y={at.y} width={width} height={LABEL_HEIGHT} rx="6" />
      <text x={at.x + LABEL_PADDING} y={at.y + LABEL_HEIGHT * 0.68}>
        {text}
      </text>
    </g>
  );
}

/** The token in hand: where it would land, the route there and what it costs. A cell with no route has only the shadow. */
function CarryMark({
  view,
  screen,
  carry,
  unit,
}: {
  view: View;
  screen: Size;
  carry: Carry;
  unit: DistanceUnit;
}) {
  const { token, goal, plan } = carry;
  const walk: Walk | null =
    plan.kind === 'far' || (plan.kind === 'go' && !plan.free) ? { path: plan.path } : null;
  const text = previewText(plan, unit);
  return (
    <g class="piece-carry" data-kind={plan.kind}>
      {walk ? <Route view={view} from={token} size={token.size} walk={walk} /> : null}
      <rect class="piece-shadow" {...footprint(view, goal, token.size)} />
      {text === null ? null : (
        <Cost view={view} screen={screen} goal={goal} size={token.size} text={text} />
      )}
    </g>
  );
}

/** The token waiting for the server's answer, dimmed where it asked to go: its disc, its initial and its name. */
function Ghost({ view, sent }: { view: View; sent: Sent }) {
  const { token, goal } = sent;
  const box = footprint(view, goal, token.size);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return (
    <g class="piece-sent">
      <circle cx={cx} cy={cy} r={box.width * 0.42} />
      <text class="piece-sent-initial" x={cx} y={cy}>
        {([...token.label][0] as string).toUpperCase()}
      </text>
      <text class="piece-sent-name" x={cx} y={box.y + box.height + 14}>
        {token.label}
      </text>
    </g>
  );
}

/** A speech bubble on the top left corner of a background character, so the game master knows it has a script. */
function ScriptMark({ view, at }: { view: View; at: Mark }) {
  const { x, y } = place(view, at.x, at.y);
  const radius = Math.max(6, Math.min(view.cellPx * 0.2, 10));
  return (
    <g class="piece-scripted" transform={`translate(${x + radius}, ${y + radius})`}>
      <circle r={radius} />
      <text y={radius * 0.12}>…</text>
    </g>
  );
}

/** The points of a route in the order the patrol walks them, joined by a line, and the cell the cursor is on. */
function RouteDrawing({ view, route }: { view: View; route: RouteMarks }) {
  const centres = route.points.map((cell) =>
    place(view, cell.x + route.size / 2, cell.y + route.size / 2),
  );
  const radius = Math.max(8, Math.min(view.cellPx * 0.3, 14));
  return (
    <g class="piece-route">
      {centres.length > 1 ? (
        <polyline
          class="piece-route-line"
          points={centres.map(({ x, y }) => `${x},${y}`).join(' ')}
        />
      ) : null}
      <rect class="piece-route-cursor" {...footprint(view, route.at, route.size)} />
      {centres.map(({ x, y }, index) => (
        <g
          // A route may pass a cell twice, so only its order tells its points apart.
          key={index}
          class="piece-route-point"
          transform={`translate(${x}, ${y})`}
        >
          <circle r={radius} />
          <text y={radius * 0.1}>{index + 1}</text>
        </g>
      ))}
    </g>
  );
}

/** The cells that an area would cover, the one it starts on when it has an aim, and the cell the cursor is on. */
function AreaDrawing({ view, area }: { view: View; area: AreaMarks }) {
  return (
    <g class="piece-area">
      {area.cells.map((cell) => (
        <rect key={`${cell.x},${cell.y}`} class="piece-area-cell" {...footprint(view, cell, 1)} />
      ))}
      {area.origin === null ? null : (
        <rect class="piece-area-origin" {...footprint(view, area.origin, 1)} />
      )}
      <rect class="piece-route-cursor" {...footprint(view, area.at, 1)} />
    </g>
  );
}

/** Cells from which a token is big enough to carry the word of its state under its bar. */
const WORD_FROM_CELL_PX = 36;

/**
 * The hit points of a token along the foot of its square: a bar of what is left with the numbers
 * where they may be read, and only the word of its state, or a bar coloured by it, where they may not.
 */
function HpBar({ view, mark }: { view: View; mark: HpMark }) {
  const box = footprint(view, mark, mark.size);
  const height = Math.max(4, Math.min(view.cellPx * 0.12, 8));
  const inset = Math.max(2, view.cellPx * 0.06);
  const width = box.width - 2 * inset;
  const y = box.y + box.height - inset - height;
  const wordy = view.cellPx >= WORD_FROM_CELL_PX;
  return (
    <g class="piece-hp" data-state={mark.state} data-numbers={mark.numbers ? 'true' : 'false'}>
      <rect
        class="piece-hp-track"
        x={box.x + inset}
        y={y}
        width={width}
        height={height}
        rx={height / 2}
      />
      <rect
        class="piece-hp-fill"
        x={box.x + inset}
        y={y}
        width={mark.numbers ? width * barFill(mark.numbers) : width}
        height={height}
        rx={height / 2}
      />
      {wordy ? (
        <text class="piece-hp-word" x={box.x + box.width / 2} y={y - 3} text-anchor="middle">
          {mark.numbers
            ? `${mark.numbers.current}/${mark.numbers.max}`
            : HP_STATE_LABELS[mark.state]}
        </text>
      ) : null}
    </g>
  );
}

/** The height of a bar of the token with room for its numbers inside, and of one without. */
const BAR_WITH_NUMBERS_PX = 13;

/** The room the word of the hit points takes above their bar. */
const HP_WORD_PX = 12;

/**
 * The bars of a token, one on top of the other from the foot of its square, over the hit points bar when
 * it has one. Each is as long as its maximum, or as what it holds when that is more: the extra is the lighter
 * stretch at its end. The numbers go inside, in the ink that reads best on its colour, where the token is big enough.
 */
function BarStack({ view, mark }: { view: View; mark: BarMark }) {
  const box = footprint(view, mark, mark.size);
  const inset = Math.max(2, view.cellPx * 0.06);
  const lettered = view.cellPx >= WORD_FROM_CELL_PX;
  const height = lettered ? BAR_WITH_NUMBERS_PX : Math.max(4, Math.min(view.cellPx * 0.12, 8));
  const hpHeight = Math.max(4, Math.min(view.cellPx * 0.12, 8));
  const width = box.width - 2 * inset;
  const hpRoom = hpHeight + 2 + (lettered ? HP_WORD_PX : 0);
  const foot = box.y + box.height - inset - (mark.aboveHp ? hpRoom : 0);
  return (
    <g class="piece-bars">
      {mark.bars.map((bar, row) => {
        const y = foot - (row + 1) * height - row * 2;
        const x = box.x + inset;
        return (
          <g key={bar.place} class="piece-bar" data-place={bar.place}>
            <rect
              class="piece-bar-track"
              x={x}
              y={y}
              width={width}
              height={height}
              rx={height / 2}
            />
            <rect
              class="piece-bar-fill"
              x={x}
              y={y}
              width={width * bar.left}
              height={height}
              rx={height / 2}
              fill={bar.color}
            />
            {bar.extra > 0 ? (
              <rect
                class="piece-bar-extra"
                x={x + width * bar.left}
                y={y}
                width={width * bar.extra}
                height={height}
                rx={height / 2}
                fill={bar.color}
              />
            ) : null}
            {lettered ? (
              <text
                class="piece-bar-numbers"
                x={box.x + box.width / 2}
                y={y + height - 3}
                text-anchor="middle"
                fill={bar.ink}
                stroke={bar.ink === '#ffffff' ? '#000000' : '#ffffff'}
              >
                {bar.numbers}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/**
 * The conditions of a token as small badges in a row along the top of its square, never outside it: each
 * with the short code of its name, and a «+N» in the last place when they do not all fit. Their names are the title of each.
 */
function ConditionBadges({ view, mark }: { view: View; mark: ConditionMark }) {
  const box = footprint(view, mark, mark.size);
  const { badge, inset, shown, hidden } = badgeLayout(view.cellPx, mark.size, mark.badges.length);
  const at = (place: number) => box.x + inset + place * (badge + 2);
  return (
    <g class="piece-conditions">
      {mark.badges.slice(0, shown).map(({ name, code }, place) => (
        <g key={name} class="piece-condition">
          <title>{name}</title>
          <rect x={at(place)} y={box.y + inset} width={badge} height={badge} rx={badge / 4} />
          <text x={at(place) + badge / 2} y={box.y + inset + badge / 2}>
            {code}
          </text>
        </g>
      ))}
      {hidden > 0 ? (
        <g class="piece-condition" data-more="true">
          <title>
            {mark.badges
              .slice(shown)
              .map(({ name }) => name)
              .join(', ')}
          </title>
          <rect x={at(shown)} y={box.y + inset} width={badge} height={badge} rx={badge / 4} />
          <text x={at(shown) + badge / 2} y={box.y + inset + badge / 2}>
            +{hidden}
          </text>
        </g>
      ) : null}
    </g>
  );
}

/**
 * What is drawn over the map while pieces are handled: the token in hand with its route and cost, the
 * one waiting for the server's answer, the one chosen, and the doors that it stands against.
 */
export function PieceOverlay({
  view,
  screen,
  unit,
  mapWidth,
  selected,
  inTurn,
  doors,
  carry,
  sent,
  placing,
  scripted,
  secrets,
  chosen,
  marquee,
  landing,
  fog,
  route,
  area,
  hp,
  bars,
  conditions,
}: Props) {
  return (
    <svg class="piece-overlay" aria-hidden="true">
      {doors.map(({ edge }) => {
        const name = `${edge.axis}-${edge.index}`;
        const { x1, y1, x2, y2 } = edgeSegment(mapWidth, edge);
        const from = place(view, x1, y1);
        const to = place(view, x2, y2);
        return (
          <line
            key={name}
            data-edge={name}
            class="piece-door"
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
          />
        );
      })}
      {scripted.map((mark) => (
        <ScriptMark key={mark.id} view={view} at={mark} />
      ))}
      {hp.map((mark) => (
        <HpBar key={mark.id} view={view} mark={mark} />
      ))}
      {bars.map((mark) => (
        <BarStack key={mark.id} view={view} mark={mark} />
      ))}
      {conditions.map((mark) => (
        <ConditionBadges key={mark.id} view={view} mark={mark} />
      ))}
      {secrets.map((mark) => (
        <rect
          key={mark.id}
          class="piece-secret"
          data-kind={mark.kind}
          {...footprint(view, mark, mark.size)}
        />
      ))}
      {chosen.map((mark) => (
        <rect key={mark.id} class="piece-chosen" {...footprint(view, mark, mark.size)} />
      ))}
      {inTurn.map((mark) => (
        <g key={mark.id} class="piece-turn" data-turn={mark.id}>
          <rect class="piece-turn-halo" {...grown(view, mark, mark.size, RING_GAP)} />
          <rect class="piece-turn-ring" {...grown(view, mark, mark.size, 1)} />
        </g>
      ))}
      {selected ? (
        <rect class="piece-selected" {...footprint(view, selected, selected.size)} />
      ) : null}
      {carry ? <CarryMark view={view} screen={screen} carry={carry} unit={unit} /> : null}
      {sent ? <Ghost view={view} sent={sent} /> : null}
      {landing.map((mark, index) => (
        <rect
          // The marks have no identity but their place in the formation.
          key={index}
          class="piece-pasting"
          data-moved={mark.moved ? 'true' : undefined}
          {...footprint(view, mark, mark.size)}
        />
      ))}
      {fog.marked.map((cell) => (
        <rect
          key={`m${cell.x},${cell.y}`}
          class="piece-fog-marked"
          data-mode={fog.mode}
          {...footprint(view, cell, 1)}
        />
      ))}
      {fog.under.map((cell) => (
        <rect
          key={`u${cell.x},${cell.y}`}
          class="piece-fog-under"
          data-mode={fog.mode}
          {...footprint(view, cell, 1)}
        />
      ))}
      {route ? <RouteDrawing view={view} route={route} /> : null}
      {area ? <AreaDrawing view={view} area={area} /> : null}
      {marquee ? <rect class="piece-marquee" {...marquee} /> : null}
      {placing ? (
        <rect
          class="piece-placing"
          {...footprint(view, placing.cell, FOOTPRINT_OF[placing.piece.category])}
        />
      ) : null}
    </svg>
  );
}
