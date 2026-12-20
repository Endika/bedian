import { useRef, useState } from 'preact/hooks';
import { gameLogErrorMessage } from '../../application/gamelog/messages';
import type { RestMode } from '../../application/rest/RestGateway';
import {
  ASK_CANCEL,
  ASK_LABELS,
  ASK_TITLE,
  ASKED,
  ASKING,
  askMessage,
} from '../../application/rest/restTexts';
import { useServices } from '../services/ServicesProvider';

const KINDS: readonly RestMode[] = ['short', 'long'];

/** The attempt of a person to ask for a rest: asking again for the same one with its key writes it once. */
type Attempt = { kind: RestMode; key: string };

/**
 * Asks the table for a rest, in the chat, as one more action of the person: it grants nothing, for the game master
 * who reads it decides. The kind is chosen after the button, and nothing is sent before.
 */
export function AskForRest({ campaignId }: { campaignId: string }) {
  const { gameLog } = useServices();
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<Attempt | null>(null);

  const ask = async (kind: RestMode) => {
    setBusy(true);
    setNote(null);
    setError(null);
    const current =
      attempt.current?.kind === kind ? attempt.current : { kind, key: crypto.randomUUID() };
    attempt.current = current;
    const sent = await gameLog.say({
      campaignId,
      requestKey: current.key,
      style: 'action',
      text: askMessage(kind),
    });
    setBusy(false);
    if (sent.ok) {
      attempt.current = null;
      setChoosing(false);
      setNote(ASKED);
    } else {
      setError(gameLogErrorMessage(sent.error));
    }
  };

  return (
    <div class="rest-ask">
      {choosing ? (
        <fieldset class="rest-spend">
          <legend>{ASK_TITLE}</legend>
          {KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              class="button"
              disabled={busy}
              onClick={() => ask(kind)}
            >
              {busy ? ASKING : ASK_LABELS[kind]}
            </button>
          ))}
          <button
            type="button"
            class="button button-quiet"
            disabled={busy}
            onClick={() => setChoosing(false)}
          >
            {ASK_CANCEL}
          </button>
        </fieldset>
      ) : (
        <button type="button" class="button button-quiet" onClick={() => setChoosing(true)}>
          {ASK_TITLE}
        </button>
      )}
      <p role="status">{note}</p>
      {error === null ? null : (
        <p class="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
