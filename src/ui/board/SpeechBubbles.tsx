import type { Size, View } from '../../application/board/editor/viewport';
import {
  type Bubble,
  bubblePlace,
  bubbleSize,
  clearOfEachOther,
} from '../../application/board/table/speechBubbles';
import type { Speakers } from '../../application/table/speakers';
import type { MapToken } from '../../domain/board/GridMap';

type Props = {
  bubbles: readonly { bubble: Bubble; token: MapToken }[];
  speakers: Pick<Speakers, 'ofToken'>;
  view: View;
  screen: Size;
};

/**
 * What the tokens are saying, over them: one bubble per speaker, which follows the token as it moves
 * and as the board is panned or zoomed, in the colour of its speaker. The chat has the same words, but
 * for the small talk of the people of a place, so the words are not read aloud; only the mark of the viewer's own bubble is.
 */
export function SpeechBubbles({ bubbles, speakers, view, screen }: Props) {
  const placed = bubbles.map(({ bubble: { key, text }, token }) => {
    const box = {
      x: token.x * view.cellPx + view.x,
      y: token.y * view.cellPx + view.y,
      width: token.size * view.cellPx,
      height: token.size * view.cellPx,
    };
    const size = bubbleSize(text);
    return {
      key,
      text,
      look: speakers.ofToken(token.id),
      ...size,
      ...bubblePlace(box, size, screen),
    };
  });
  const tops = clearOfEachOther(placed);
  return (
    <div class="speech-layer">
      {placed.map(({ key, text, look, width, x, below, tail }, index) => (
        <p
          key={key}
          class="speech-bubble"
          data-below={below ? 'true' : undefined}
          data-tint={look.tint}
          style={{
            left: `${x}px`,
            top: `${tops[index]}px`,
            width: `${width}px`,
            '--tail': `${tail}px`,
          }}
        >
          {look.you ? (
            <span class="speech-you" role="img" aria-label="Habla tu personaje">
              tú
            </span>
          ) : null}
          <span aria-hidden="true">{text}</span>
        </p>
      ))}
    </div>
  );
}
