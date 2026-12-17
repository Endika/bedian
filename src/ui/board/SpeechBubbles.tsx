import type { Size, View } from '../../application/board/editor/viewport';
import {
  type Bubble,
  bubblePlace,
  bubbleSize,
  clearOfEachOther,
} from '../../application/board/table/speechBubbles';
import type { MapToken } from '../../domain/board/GridMap';

type Props = {
  bubbles: readonly { bubble: Bubble; token: MapToken }[];
  view: View;
  screen: Size;
};

/**
 * What the tokens are saying, over them: one bubble per speaker, which follows the token as it moves
 * and as the board is panned or zoomed. The chat has the same words, so none of this is read aloud.
 */
export function SpeechBubbles({ bubbles, view, screen }: Props) {
  const placed = bubbles.map(({ bubble: { key, text }, token }) => {
    const box = {
      x: token.x * view.cellPx + view.x,
      y: token.y * view.cellPx + view.y,
      width: token.size * view.cellPx,
      height: token.size * view.cellPx,
    };
    const size = bubbleSize(text);
    return { key, text, ...size, ...bubblePlace(box, size, screen) };
  });
  const tops = clearOfEachOther(placed);
  return (
    <div class="speech-layer" aria-hidden="true">
      {placed.map(({ key, text, width, x, below, tail }, index) => (
        <p
          key={key}
          class="speech-bubble"
          data-below={below ? 'true' : undefined}
          style={{
            left: `${x}px`,
            top: `${tops[index]}px`,
            width: `${width}px`,
            '--tail': `${tail}px`,
          }}
        >
          {text}
        </p>
      ))}
    </div>
  );
}
