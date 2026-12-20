import type { SecretAction } from '../../application/board/BoardGateway';
import type { SecretRow } from '../../application/board/secrets/secretRows';
import { EditorIcon } from '../maps/icons';

type Props = {
  id: string;
  rows: readonly SecretRow[];
  /** Whether the rows are the game master's own, with difficulties and numbers, or what someone else's tokens found. */
  numbers: boolean;
  /** Whose view it is when it is not the master's. */
  viewerLabel: string;
  chosen: string | null;
  onChoose(row: SecretRow): void;
  /** Whether something asked of a zone is on its way, and what went wrong with the last one. */
  busy: boolean;
  problem: string;
  onAct(row: SecretRow, action: SecretAction): void;
  /** Shows to the players the creature of a row that hides and was noticed. */
  onReveal(row: SecretRow): void;
  onClose(): void;
};

/** What the map hides, and what each token made of it. Choosing a zone shows where it lies on the board; the game master arms, disarms or marks as found from here. */
export function SecretsPanel({
  id,
  rows,
  numbers,
  viewerLabel,
  chosen,
  onChoose,
  busy,
  problem,
  onAct,
  onReveal,
  onClose,
}: Props) {
  return (
    <aside class="table-pieces table-secrets" id={id} aria-label="Secretos">
      <header class="table-pieces-head">
        <h2>Secretos</h2>
        <button
          type="button"
          class="icon-button"
          aria-label="Cerrar los secretos"
          data-tip="Cerrar"
          onClick={onClose}
        >
          <EditorIcon name="close" />
        </button>
      </header>
      <p class="form-note">
        {numbers
          ? 'Lo que esconde el mapa y lo que ha notado cada ficha.'
          : `Esto es lo que han notado las fichas de ${viewerLabel}.`}
      </p>
      {problem === '' ? null : (
        <p class="form-error" role="alert">
          {problem}
        </p>
      )}
      {rows.length === 0 ? (
        <p class="form-note">
          {numbers ? 'Este mapa no esconde nada.' : 'Todavía no han notado nada.'}
        </p>
      ) : (
        <ul class="secret-list">
          {rows.map((row) => (
            <li key={row.id} class="secret-row">
              <button
                type="button"
                class="secret-choose"
                aria-pressed={chosen === row.id}
                onClick={() => onChoose(row)}
              >
                <span class="secret-title">{row.title}</span>
                {row.kind === row.title ? null : <span class="secret-kind">{row.kind}</span>}
                {row.difficulty === null ? null : (
                  <span class="secret-difficulty">{row.difficulty}</span>
                )}
              </button>
              {row.clue === null ? null : (
                <p class="secret-clue">
                  <span class="secret-sense">{row.clue.sense}</span>
                  {row.clue.reach === null ? null : (
                    <span class="secret-reach">{row.clue.reach}</span>
                  )}
                  <span class="secret-words">{row.clue.text}</span>
                </p>
              )}
              {row.trap === null ? null : (
                <p class="secret-trap" data-armed={row.trap.armed ? 'true' : 'false'}>
                  {row.trap.state}
                </p>
              )}
              {row.stepped === null ? null : <p class="secret-stepped">{row.stepped}</p>}
              {numbers ? (
                <div class="secret-actions">
                  {row.trap === null ? null : row.trap.armed ? (
                    <ActButton busy={busy} onClick={() => onAct(row, 'disarm')}>
                      Desarmar
                    </ActButton>
                  ) : (
                    <ActButton busy={busy} onClick={() => onAct(row, 'rearm')}>
                      Rearmar
                    </ActButton>
                  )}
                  {row.trap?.pending ? (
                    <ActButton busy={busy} onClick={() => onAct(row, 'finish')}>
                      Aplicar su efecto
                    </ActButton>
                  ) : null}
                  {row.reveal === null ? null : (
                    <ActButton busy={busy} onClick={() => onReveal(row)}>
                      Revelar
                    </ActButton>
                  )}
                  {row.canFind ? (
                    <ActButton busy={busy} onClick={() => onAct(row, 'found')}>
                      Marcar como encontrada
                    </ActButton>
                  ) : null}
                </div>
              ) : null}
              {numbers ? (
                row.marks.length === 0 ? (
                  <p class="form-note">Nadie se ha acercado aún.</p>
                ) : (
                  <ul class="secret-marks">
                    {row.marks.map(({ tokenId, text, found }) => (
                      <li key={tokenId} data-found={found ? 'true' : undefined}>
                        {text}
                        {found ? ' · lo nota' : ''}
                      </li>
                    ))}
                  </ul>
                )
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

function ActButton({
  busy,
  onClick,
  children,
}: {
  busy: boolean;
  onClick(): void;
  children: string;
}) {
  return (
    <button type="button" class="button button-quiet" disabled={busy} onClick={onClick}>
      {children}
    </button>
  );
}
