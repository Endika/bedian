import { useRef, useState } from 'preact/hooks';
import {
  HIT_DICE_TITLE,
  hitDiceText,
  needsBlockLines,
  SPENDING,
  spendErrorMessage,
  spendLabel,
  spentText,
  windowText,
} from '../../application/rest/restTexts';
import { useServices } from '../services/ServicesProvider';
import { AskForRest } from './AskForRest';
import { useHitDice } from './useHitDice';

type Props = {
  campaignId: string;
  characterId: string;
  asks?: boolean;
  /** So the sheet that shows the hit points is read again. */
  onSpent: () => void;
};

/** Asking again for the same die with its key spends it once. */
type Attempt = { key: string; sides: number };

/** For the player of the character and the game master; nothing for anyone else. */
export function RestBlock({ campaignId, characterId, onSpent, asks = false }: Props) {
  const { rest } = useServices();
  const { view, look } = useHitDice(campaignId, characterId);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<Attempt | null>(null);
  if (view === null) return null;

  const spend = async (sides: number) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    setError(null);
    const current =
      attempt.current?.sides === sides ? attempt.current : { key: crypto.randomUUID(), sides };
    attempt.current = current;
    const done = await rest.spend({ campaignId, characterId, requestKey: current.key, sides });
    setBusy(false);
    if (done.ok) {
      attempt.current = null;
      setNote(spentText(done.value));
      onSpent();
    } else {
      setError(spendErrorMessage(done.error));
      // After a failure that may have got there, the same key is the same die; after any other nothing happened.
      if (done.error !== 'network' && done.error !== 'unknown' && done.error !== 'unavailable') {
        attempt.current = null;
      }
    }
    await look();
  };

  return (
    <section class="sheet-block rest-block" aria-labelledby={`rest-block-${characterId}`}>
      <details open={view.open || view.needs !== null}>
        <summary>
          <h2 id={`rest-block-${characterId}`}>{HIT_DICE_TITLE}</h2>
          <span>{hitDiceText(view.dice)}</span>
        </summary>
        {view.needs === null
          ? null
          : needsBlockLines(view.needs).map((line) => (
              <p key={line} class="rest-needs-line">
                {line}
              </p>
            ))}
        {view.open ? <p>{windowText(view)}</p> : null}
        {view.open ? (
          <div class="rest-spend">
            {view.dice.map(({ sides, roll }) =>
              roll === null ? null : (
                <button
                  key={sides}
                  type="button"
                  class="button"
                  disabled={busy}
                  onClick={() => spend(sides)}
                >
                  {busy ? SPENDING : spendLabel(roll)}
                </button>
              ),
            )}
          </div>
        ) : null}
        <p role="status">{note}</p>
        {asks ? <AskForRest campaignId={campaignId} /> : null}
        {error === null ? null : (
          <p class="form-error" role="alert">
            {error}
          </p>
        )}
      </details>
    </section>
  );
}
