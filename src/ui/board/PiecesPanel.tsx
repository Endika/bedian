import { useState } from 'preact/hooks';
import { CATEGORY_LABELS } from '../../application/board/editor/entities';
import {
  ALLY,
  type NewPiece,
  newPiece,
  type PendingSeat,
  PIECE_KINDS,
  type PieceKind,
} from '../../application/board/table/pieces';
import { MAX_LABEL_LENGTH, SIZE_CATEGORIES, type SizeCategory } from '../../domain/board/GridMap';
import { EditorIcon } from '../maps/icons';

type Props = {
  id: string;
  pending: readonly PendingSeat[];
  onPlace(piece: NewPiece): void;
  onDragStart(piece: NewPiece): void;
  onDragEnd(): void;
  onClose(): void;
};

/** A piece to drag onto the map: pointers drag it, and the button beside it places it from the keyboard or with a touch. */
function Draggable({
  piece,
  caption,
  props,
}: {
  piece: NewPiece;
  caption: string;
  props: Pick<Props, 'onPlace' | 'onDragStart' | 'onDragEnd'>;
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
        {caption}
      </span>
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

/** The pieces the game master puts on the board: the characters of the seats without a token, and new ones. */
export function PiecesPanel({ id, pending, onPlace, onDragStart, onDragEnd, onClose }: Props) {
  const [kind, setKind] = useState(ALLY);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SizeCategory>('medium');
  const handlers = { onPlace, onDragStart, onDragEnd };
  const made = newPiece(kind, name, category);
  return (
    <aside class="table-pieces" id={id} aria-label="Fichas">
      <header class="table-pieces-head">
        <h2>Fichas</h2>
        <button
          type="button"
          class="icon-button"
          aria-label="Cerrar las fichas"
          data-tip="Cerrar"
          onClick={onClose}
        >
          <EditorIcon name="close" />
        </button>
      </header>
      <section aria-labelledby="pieces-seats">
        <h3 id="pieces-seats">Plazas sin ficha</h3>
        {pending.length === 0 ? (
          <p class="form-note">Cada plaza con personaje ya tiene su ficha en el tablero.</p>
        ) : (
          pending.map(({ seatId, piece }) => (
            <Draggable key={seatId} piece={piece} caption={piece.label} props={handlers} />
          ))
        )}
      </section>
      <section aria-labelledby="pieces-new">
        <h3 id="pieces-new">Ficha nueva</h3>
        <label>
          Tipo
          <select
            class="control"
            value={kind.id}
            onChange={(event) =>
              setKind(
                PIECE_KINDS.find((option) => option.id === event.currentTarget.value) as PieceKind,
              )
            }
          >
            {PIECE_KINDS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nombre
          <input
            class="control"
            type="text"
            value={name}
            maxLength={MAX_LABEL_LENGTH}
            onInput={(event) => setName(event.currentTarget.value)}
          />
        </label>
        <label>
          Tamaño
          <select
            class="control"
            value={category}
            onChange={(event) => setCategory(event.currentTarget.value as SizeCategory)}
          >
            {SIZE_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {CATEGORY_LABELS[option]}
              </option>
            ))}
          </select>
        </label>
        <Draggable piece={made} caption={made.label} props={handlers} />
      </section>
    </aside>
  );
}
