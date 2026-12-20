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
  /** Whether the table is run by an AI, which the people at it may ask for a rest in the chat. */
  asks?: boolean;
  /** Called when a die was spent, so the sheet that shows the hit points is read again. */
  onSpent: () => void;
};

/** The attempt of a person to spend a die: asking again for the same die with its key is the same die. */
type Attempt = { key: string; sides: number };

/**
 * The block «Descanso» of a character's sheet at the table, for who plays it and for the game master: the hit dice
 * it has left and, while a short rest is open for it, a button to spend each one, which shows the roll that heals.
 * It shows nothing to anyone else.
 */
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
      <h2 id={`rest-block-${characterId}`}>{HIT_DICE_TITLE}</h2>
      <p>{hitDiceText(view.dice)}</p>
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
    </section>
  );
}
