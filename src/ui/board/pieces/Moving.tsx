import type { Size, View } from '../../../application/board/editor/viewport';
import { placeLabel } from '../../../application/board/table/labelPlace';
import { previewText } from '../../../application/board/table/previewText';
import type { Cell } from '../../../domain/board/edges';
import type { DistanceUnit } from '../../../domain/campaign/distanceUnit';
import type { Carry, Sent } from '../useTableControl';
import { footprint, place } from './geometry';

const LABEL_HEIGHT = 24;
const LABEL_PADDING = 8;
const CHAR_WIDTH = 8;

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
export function CarryMark({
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
export function Ghost({ view, sent }: { view: View; sent: Sent }) {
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
