import type { PendingCast } from '../../application/board/table/pieces';
import type { BoardToken } from '../../domain/board/BoardToken';
import { EditorIcon } from '../maps/icons';
import { AmbientSection } from './AmbientSection';
import { CreatureSection } from './CreatureSection';
import { Draggable, type PieceHandlers } from './Draggable';
import { PeopleSection } from './PeopleSection';
import { TownsfolkSection } from './TownsfolkSection';

type Props = PieceHandlers & {
  id: string;
  pending: readonly PendingCast[];
  campaignId: string;
  tokens: readonly BoardToken[];
  onClose(): void;
};

/** The pieces the game master puts on the board: the characters of the seats without a token, creatures of the bestiary, people and background characters. */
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
  const handlers = { onPlace, onDragStart, onDragEnd };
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
      <CreatureSection handlers={handlers} />
      <PeopleSection handlers={handlers} />
      <TownsfolkSection campaignId={campaignId} tokens={tokens} handlers={handlers} />
      <AmbientSection handlers={handlers} />
    </aside>
  );
}
