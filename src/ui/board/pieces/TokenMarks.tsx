import type { View } from '../../../application/board/editor/viewport';
import type { BarMark } from '../../../application/board/table/barMarks';
import { badgeLayout, type ConditionMark } from '../../../application/board/table/conditionMarks';
import {
  barFill,
  HP_STATE_LABELS,
  type HpMark,
} from '../../../application/board/table/hitPointBars';
import { footprint, type Mark, place } from './geometry';

/** A speech bubble on the top left corner of a background character, so the game master knows it has a script. */
export function ScriptMark({ view, at }: { view: View; at: Mark }) {
  const { x, y } = place(view, at.x, at.y);
  const radius = Math.max(6, Math.min(view.cellPx * 0.2, 10));
  return (
    <g class="piece-scripted" transform={`translate(${x + radius}, ${y + radius})`}>
      <circle r={radius} />
      <text y={radius * 0.12}>…</text>
    </g>
  );
}

/** Cells from which a token is big enough to carry the word of its state under its bar. */
const WORD_FROM_CELL_PX = 36;

const thinBar = (view: View): number => Math.max(4, Math.min(view.cellPx * 0.12, 8));
const insetOf = (view: View): number => Math.max(2, view.cellPx * 0.06);

/**
 * The hit points of a token along the foot of its square: a bar of what is left with the numbers
 * where they may be read, and only the word of its state, or a bar coloured by it, where they may not.
 */
export function HpBar({ view, mark }: { view: View; mark: HpMark }) {
  const box = footprint(view, mark, mark.size);
  const height = thinBar(view);
  const inset = insetOf(view);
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
export function BarStack({ view, mark }: { view: View; mark: BarMark }) {
  const box = footprint(view, mark, mark.size);
  const inset = insetOf(view);
  const lettered = view.cellPx >= WORD_FROM_CELL_PX;
  const height = lettered ? BAR_WITH_NUMBERS_PX : thinBar(view);
  const width = box.width - 2 * inset;
  const hpRoom = thinBar(view) + 2 + (lettered ? HP_WORD_PX : 0);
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
export function ConditionBadges({ view, mark }: { view: View; mark: ConditionMark }) {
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
