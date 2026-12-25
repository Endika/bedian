import { useState } from 'preact/hooks';

type Props = {
  isGm: boolean;
  onGoOn(): Promise<void>;
  /** Ends the combat; says what went wrong, or null when it ended. */
  onEnd(): Promise<string | null>;
};

/** Asks the people of the table what happens to a combat in which no character of a player is on its feet. */
export function NobodyStanding({ isGm, onGoOn, onEnd }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const end = async () => {
    if (busy) return;
    setBusy(true);
    setError(await onEnd());
    setBusy(false);
  };

  return (
    <>
      <p class="turn-banner-text" role="status">
        No queda en pie ningún personaje jugador. ¿Seguís viendo el combate?
        {isGm ? null : <span class="form-note"> Terminarlo le toca a quien creó la mesa.</span>}
      </p>
      <button type="button" class="button button-quiet" onClick={onGoOn}>
        Seguir viendo
      </button>
      {isGm ? (
        <button
          type="button"
          class="button button-quiet"
          aria-disabled={busy ? 'true' : undefined}
          onClick={end}
        >
          Terminar el combate
        </button>
      ) : null}
      {error === null ? null : (
        <p class="form-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
