import { useId, useRef, useState } from 'preact/hooks';
import type { GameSession } from '../../application/table/SessionGateway';
import {
  SUMMARY_MAX_LENGTH,
  type SummaryAction,
  summaryNotice,
} from '../../application/table/sessions';
import type { SessionsView } from './useSessions';

const LABELS: Record<SummaryAction, string> = {
  ask: 'Escribirlo ahora',
  retry: 'Intentarlo de nuevo',
  write: 'Escribirlo a mano',
  read: 'Leer y corregir',
};

type Draft = { summary: string; summaryGm: string };

/**
 * The summaries of the session that closed last, for the game master: where they stand, the way to ask
 * for them again, and to read and correct both (the one for the group and the one only the game master
 * reads). Players are shown nothing here.
 */
export function SessionSummary({
  session,
  aiRuns,
  view,
}: {
  session: GameSession;
  /** The AI is the game master: whoever reads this plays too, so what only it knows stays folded. */
  aiRuns: boolean;
  view: Pick<SessionsView, 'summarising' | 'summarise' | 'readGm' | 'write'>;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveFlight = useRef(false);
  const ids = { group: useId(), gm: useId() };
  const notice = summaryNotice(session, view.summarising === session.number);
  if (notice === null) return null;

  const ask = async (retry: boolean) => {
    setError(null);
    setError(await view.summarise(session.number, retry));
  };

  const edit = async () => {
    setError(null);
    const gm = await view.readGm(session.number);
    if (!gm.ok) {
      setError(gm.message);
      return;
    }
    setDraft({ summary: session.summary ?? '', summaryGm: gm.text ?? '' });
  };

  const save = async (texts: Draft) => {
    // A second click while one save is on its way is the same save.
    if (saveFlight.current) return;
    saveFlight.current = true;
    setSaving(true);
    const message = await view.write(session.number, texts);
    saveFlight.current = false;
    setSaving(false);
    setError(message);
    if (message === null) setDraft(null);
  };

  const run: Record<SummaryAction, () => Promise<void>> = {
    ask: () => ask(false),
    retry: () => ask(true),
    write: edit,
    read: edit,
  };

  const gmField = (label: string) =>
    draft === null ? null : (
      <>
        <label for={ids.gm}>{label}</label>
        <textarea
          id={ids.gm}
          rows={6}
          maxLength={SUMMARY_MAX_LENGTH}
          value={draft.summaryGm}
          onInput={(event) => setDraft({ ...draft, summaryGm: event.currentTarget.value })}
        />
      </>
    );

  return (
    <section class="session-summary" aria-label={`Resumen de la sesión ${session.number}`}>
      <p class="session-summary-state" aria-live="polite">
        {notice.text}
      </p>
      {draft === null
        ? notice.actions.map((action) => (
            <button
              key={action}
              type="button"
              class="button button-quiet"
              onClick={() => void run[action]()}
            >
              {LABELS[action]}
            </button>
          ))
        : null}
      {draft !== null ? (
        <form
          class="session-summary-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save(draft);
          }}
        >
          <label for={ids.group}>Para el grupo</label>
          <textarea
            id={ids.group}
            rows={6}
            maxLength={SUMMARY_MAX_LENGTH}
            value={draft.summary}
            onInput={(event) => setDraft({ ...draft, summary: event.currentTarget.value })}
          />
          {aiRuns ? (
            <details class="session-summary-secret">
              <summary>Para el máster IA (puede destriparte la historia)</summary>
              {gmField('Lo que recuerda el máster')}
            </details>
          ) : (
            gmField('Para el máster (solo lo lees tú)')
          )}
          <div class="session-summary-buttons">
            <button type="submit" class="button" aria-disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
            <button
              type="button"
              class="button button-quiet"
              onClick={() => {
                setError(null);
                setDraft(null);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      {error !== null ? (
        <p class="form-error session-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
