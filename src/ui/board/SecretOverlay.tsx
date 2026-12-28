import type { View } from '../../application/board/editor/viewport';
import type { FoundMark } from '../../application/board/secrets/foundMarks';
import type { Cell } from '../../domain/board/edges';
import type { ClueSense } from '../../domain/board/GridMap';

type Props = {
  view: View;
  /** A tint over the cells and one sign on each. */
  marks: readonly FoundMark[];
  /** Outlined. */
  focus: readonly Cell[];
};

const SIGN_MIN_PX = 14;
const SIGN_MAX_PX = 30;

/** In cells. A trap is often what a chest or a lever hides: its sign leaves them in sight. */
const TRAP_SIGN = 0.4;

const box = (view: View, { x, y }: Cell) => ({
  x: x * view.cellPx + view.x,
  y: y * view.cellPx + view.y,
  width: view.cellPx,
  height: view.cellPx,
});

function TrapSign({ r }: { r: number }) {
  return (
    <>
      <path class="found-sign-body" d={`M0 ${-r}L${r * 1.05} ${r * 0.85}H${-r * 1.05}Z`} />
      <path class="found-sign-ink" d={`M0 ${-r * 0.35}V${r * 0.25}`} />
      <circle class="found-sign-dot" cx="0" cy={r * 0.55} r={r * 0.1} />
    </>
  );
}

function SecretSign({ r }: { r: number }) {
  return (
    <>
      <circle class="found-sign-body" r={r} />
      <circle class="found-sign-ink" cx={-r * 0.12} cy={-r * 0.12} r={r * 0.42} />
      <path class="found-sign-ink" d={`M${r * 0.2} ${r * 0.2}L${r * 0.62} ${r * 0.62}`} />
    </>
  );
}

/** For something that stirs where nobody sees what. */
function StirSign({ r }: { r: number }) {
  return (
    <>
      <circle class="found-sign-body" r={r} />
      <circle class="found-sign-ink" r={r * 0.55} />
      <circle class="found-sign-spot" r={r * 0.17} />
    </>
  );
}

/** The badge tells the sense by its shape. */
function SenseBadge({ sense, r }: { sense: Exclude<ClueSense, 'sight'>; r: number }) {
  const s = r * 0.5;
  return (
    <g class="found-sense" transform={`translate(${r * 0.95} ${-r * 0.95})`}>
      <circle class="found-sense-body" r={s * 1.7} />
      {sense === 'sound' ? (
        <>
          <path
            class="found-sense-ink"
            d={`M${-s * 0.3} ${-s * 0.8}Q${s * 0.5} 0 ${-s * 0.3} ${s * 0.8}`}
          />
          <path
            class="found-sense-ink"
            d={`M${s * 0.4} ${-s * 1.2}Q${s * 1.5} 0 ${s * 0.4} ${s * 1.2}`}
          />
        </>
      ) : (
        <>
          <path
            class="found-sense-ink"
            d={`M${-s * 0.5} ${s * 1.2}C${-s * 1.3} ${s * 0.3} ${s * 0.3} ${-s * 0.3} ${-s * 0.5} ${-s * 1.2}`}
          />
          <path
            class="found-sense-ink"
            d={`M${s * 0.5} ${s * 1.2}C${-s * 0.3} ${s * 0.3} ${s * 1.3} ${-s * 0.3} ${s * 0.5} ${-s * 1.2}`}
          />
        </>
      )}
    </g>
  );
}

/** The kind reads by the sign's shape alone, without colour. Takes no clicks. */
export function SecretOverlay({ view, marks, focus }: Props) {
  const size = Math.max(SIGN_MIN_PX, Math.min(view.cellPx * 0.7, SIGN_MAX_PX));
  const trapSize = Math.max(SIGN_MIN_PX, Math.min(view.cellPx * TRAP_SIGN, SIGN_MAX_PX));
  return (
    <svg class="piece-overlay" aria-hidden="true">
      {marks.map(({ id, kind, cells, anchor, sense }) => {
        const at = box(view, anchor);
        return (
          <g key={id} class="found-zone" data-kind={kind} data-sense={sense ?? undefined}>
            {cells.map((cell) => (
              <rect key={`${cell.x},${cell.y}`} class="found-cell" {...box(view, cell)} />
            ))}
            <g
              class="found-sign"
              transform={
                kind === 'trap'
                  ? `translate(${at.x + at.width - trapSize / 2 - 2} ${at.y + trapSize / 2 + 2})`
                  : `translate(${at.x + at.width / 2} ${at.y + at.height / 2})`
              }
            >
              {kind === 'trap' ? (
                <TrapSign r={trapSize / 2} />
              ) : kind === 'stir' ? (
                <StirSign r={size / 2} />
              ) : (
                <SecretSign r={size / 2} />
              )}
              {sense === null || sense === 'sight' ? null : (
                <SenseBadge sense={sense} r={size / 2} />
              )}
            </g>
          </g>
        );
      })}
      {focus.map((cell) => (
        <rect key={`${cell.x},${cell.y}`} class="found-focus" {...box(view, cell)} />
      ))}
    </svg>
  );
}
