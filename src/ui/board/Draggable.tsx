import type { NewPiece } from '../../application/board/table/pieces';
import { EditorIcon } from '../maps/icons';

export type PieceHandlers = {
  onPlace(piece: NewPiece): void;
  onDragStart(piece: NewPiece): void;
  onDragEnd(): void;
};

/** A piece to drag onto the map: pointers drag it, and the button beside it places it from the keyboard or with a touch. */
export function Draggable({
  piece,
  caption,
  note,
  face,
  props,
}: {
  piece: NewPiece;
  caption: string;
  note?: string | undefined;
  /** The address of the picture its token will wear, or null for the initial. */
  face?: string | null | undefined;
  props: PieceHandlers;
}) {
  return (
    <div class="piece-row">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dragging is a shortcut for the pointer; the button beside it does the same */}
      <span
        class="piece-chip"
        data-side={piece.side}
        draggable
        onDragStart={(event) => {
          event.dataTransfer?.setData('text/plain', piece.label);
          props.onDragStart(piece);
        }}
        onDragEnd={props.onDragEnd}
      >
        {face ? (
          <img class="piece-face" src={face} alt="" width={28} height={28} loading="lazy" />
        ) : null}
        {caption}
      </span>
      {note && <span class="form-note">{note}</span>}
      <button
        type="button"
        class="icon-button"
        aria-label={`Colocar a ${piece.label}`}
        data-tip="Colocar"
        onClick={() => props.onPlace(piece)}
      >
        <EditorIcon name="plus" />
      </button>
    </div>
  );
}
