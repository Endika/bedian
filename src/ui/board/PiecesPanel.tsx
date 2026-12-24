import { useState } from 'preact/hooks';
import { CATEGORY_LABELS } from '../../application/board/editor/entities';
import {
  ALLY,
  FOE,
  newPiece,
  type PendingCast,
  PIECE_KINDS,
  type PieceKind,
} from '../../application/board/table/pieces';
import type { BoardToken } from '../../domain/board/BoardToken';
import { MAX_LABEL_LENGTH, SIZE_CATEGORIES, type SizeCategory } from '../../domain/board/GridMap';
import { categoryOfMonster } from '../../domain/board/monsterCategory';
import { EditorIcon } from '../maps/icons';
import { MonsterSearch } from '../search/MonsterSearch';
import { AmbientSection } from './AmbientSection';
import { Draggable, type PieceHandlers } from './Draggable';
import { TownsfolkSection } from './TownsfolkSection';

type Props = PieceHandlers & {
  id: string;
  pending: readonly PendingCast[];
  campaignId: string;
  tokens: readonly BoardToken[];
  onClose(): void;
};

/** The pieces the game master puts on the board: the characters of the seats without a token, and new ones. */
export function PiecesPanel({
  id,
  pending,
  campaignId,
  tokens,
  onPlace,
  onDragStart,
  onDragEnd,
  onClose,
}: Props) {
  const [kind, setKind] = useState(ALLY);
  const [name, setName] = useState('');
  const [fromBestiary, setFromBestiary] = useState(false);
  const [monsterId, setMonsterId] = useState<string | null>(null);
  const [category, setCategory] = useState<SizeCategory>('medium');
  const handlers = { onPlace, onDragStart, onDragEnd };
  const made = newPiece(kind, name, category, monsterId);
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
      <section aria-labelledby="pieces-cast">
        <h3 id="pieces-cast">Colocar personajes</h3>
        {pending.length === 0 ? (
          <p class="form-note">
            Todos los personajes asignados a las plazas ya están en el tablero.
          </p>
        ) : (
          pending.map(({ seatId, person, pieces }) => (
            <fieldset key={seatId} class="piece-person">
              <legend>{person}</legend>
              {pieces.map(({ piece, principal }) => (
                <Draggable
                  key={piece.characterId}
                  piece={piece}
                  caption={piece.label}
                  note={principal ? 'principal' : undefined}
                  props={handlers}
                />
              ))}
            </fieldset>
          ))
        )}
      </section>
      <section aria-labelledby="pieces-new">
        <h3 id="pieces-new">Ficha nueva</h3>
        <fieldset class="piece-source">
          <legend class="visually-hidden">Origen de la ficha</legend>
          {[
            { label: 'Del bestiario', bestiary: true },
            { label: 'Genérico', bestiary: false },
          ].map(({ label, bestiary }) => (
            <button
              key={label}
              type="button"
              class="tool"
              aria-pressed={fromBestiary === bestiary}
              onClick={() => {
                if (fromBestiary === bestiary) return;
                setFromBestiary(bestiary);
                setMonsterId(null);
                setName('');
              }}
            >
              {label}
            </button>
          ))}
        </fieldset>
        {fromBestiary ? (
          <MonsterSearch
            selectedId={monsterId}
            onPick={(monster) => {
              setMonsterId(monster.id);
              setName(monster.name);
              setCategory(categoryOfMonster(monster));
              setKind(FOE);
            }}
          />
        ) : null}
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
      <TownsfolkSection campaignId={campaignId} tokens={tokens} handlers={handlers} />
      <AmbientSection handlers={handlers} />
    </aside>
  );
}
