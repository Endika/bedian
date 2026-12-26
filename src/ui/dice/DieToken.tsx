import type { Ref } from 'preact';
import type { RollerPiece } from '../../application/dice/rollerToken';
import { SIDE_COLOURS } from '../maps/drawTokens';
import { cssColour } from '../maps/palette';

type Props = {
  piece: RollerPiece;
  picture?: HTMLImageElement | undefined;
  elementRef: Ref<HTMLDivElement>;
};

export function DieToken({ piece, picture, elementRef }: Props) {
  const style = {
    '--preview-ring': cssColour(SIDE_COLOURS[piece.side]),
    '--preview-body': cssColour('tokenBody'),
    '--preview-text': cssColour('tokenText'),
    '--preview-edge': cssColour('tokenEdge'),
    visibility: 'hidden',
  };
  return (
    <div ref={elementRef} class="die-token token-preview" aria-hidden="true" style={style}>
      {picture ? <img src={picture.src} alt="" /> : ([...piece.label][0] ?? '?').toUpperCase()}
    </div>
  );
}
