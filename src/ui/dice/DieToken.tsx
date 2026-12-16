import type { Ref } from 'preact';
import type { RollerPiece } from '../../application/dice/rollerToken';
import { SIDE_COLOURS } from '../maps/drawEntities';
import { cssColour } from '../maps/palette';

type Props = {
  piece: RollerPiece;
  /** The stage moves it each frame, so it follows the die without drawing the page again. */
  elementRef: Ref<HTMLDivElement>;
};

/** The roller's piece, faint, over the board: it goes where the die goes. */
export function DieToken({ piece, elementRef }: Props) {
  const style = {
    '--preview-ring': cssColour(SIDE_COLOURS[piece.side]),
    '--preview-body': cssColour('tokenBody'),
    '--preview-text': cssColour('tokenText'),
    '--preview-edge': cssColour('tokenEdge'),
    visibility: 'hidden',
  };
  return (
    <div ref={elementRef} class="die-token token-preview" aria-hidden="true" style={style}>
      {([...piece.label][0] ?? '?').toUpperCase()}
    </div>
  );
}
