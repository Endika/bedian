import { useRef } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { DeleteBoard } from './DeleteBoard';

/** What the board tells the header of the table, for whoever runs it to change from one map to another. */
export type BoardChoice = {
  boards: readonly BoardSummary[];
  shown: BoardSummary;
  choose(boardId: string): void;
  /** Called once the board is gone. */
  deleted(board: BoardSummary): void;
};

type Props = { choice: BoardChoice; combatOn: boolean };

/** Says which map is on the table and opens the others. */
export function BoardMenu({ choice, combatOn }: Props) {
  const { boards, shown, choose, deleted } = choice;
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <details class="table-board-menu" ref={menu}>
      <summary class="button button-quiet">
        <span class="table-board-menu-name">
          <span class="narrow-hidden">Mapa: </span>
          {shown.name}
        </span>
      </summary>
      <div class="table-board-pick">
        {boards.length > 1 ? (
          <label>
            Tablero{' '}
            <select
              class="control"
              value={shown.id}
              onChange={(event) => choose(event.currentTarget.value)}
            >
              {boards.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.active ? `${candidate.name} (activo)` : candidate.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <DeleteBoard
          key={shown.id}
          board={shown}
          combatOn={combatOn}
          onDeleted={(gone) => {
            (menu.current as HTMLDetailsElement).open = false;
            deleted(gone);
          }}
        />
      </div>
    </details>
  );
}
