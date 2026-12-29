import { useEffect, useMemo, useState } from 'preact/hooks';
import { cannotCompleteMessage } from '../../../application/campaign/dossier/completionMessages';
import {
  checkDraft,
  type DraftForm,
  type DraftIssue,
  defaultParty,
  SUGGESTIONS,
  withCount,
  withLevel,
} from '../../../application/campaign/dossier/draftForm';
import { createDraftRun } from '../../../application/campaign/dossier/draftRun';
import {
  flourishAt,
  WORKING_MESSAGE,
  WORKING_NOTE,
  writerErrorMessage,
} from '../../../application/campaign/dossier/writerMessages';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import {
  MAX_CHARACTER_LEVEL,
  MAX_PLAYERS,
  MAX_REQUEST_LENGTH,
} from '../../../domain/campaign/dossier/draftRequest';
import { parseUnfinishedDossier } from '../../../domain/campaign/dossier/parseDossier';
import { focusField } from '../../auth/focusField';
import { useServices } from '../../services/ServicesProvider';
import '../../auth/forms.css';
import './dossier.css';

type Props = {
  campaignId: string;
  /** Set to complete an existing dossier; without it a new one is asked for. */
  begun?: () => Dossier;
  /** `sent` is the dossier that was to be completed, as it was when asked. */
  onDrafted(dossier: Dossier, sent?: Dossier): void;
  onCancel(): void;
};

const NEW = {
  title: 'Que lo prepare la IA',
  lead: 'Cuéntale al máster qué aventura quieres. El dosier se abre aquí sin guardarse: revísalo, cámbialo y guarda cuando quieras.',
  request: 'Tu petición',
  submit: 'Preparar el dosier',
  working: 'Preparando…',
};

const COMPLETE: typeof NEW = {
  title: 'Completar con la IA',
  lead: 'La IA rellena lo que está vacío y añade lo que falta, a partir de lo que has escrito. Lo escrito no se toca. Puedes seguir escribiendo mientras trabaja, y no se guarda nada hasta que tú guardes.',
  request: 'Tu petición (opcional)',
  submit: 'Completar el dosier',
  working: 'Completando…',
};

const CANCELLED =
  'Has cancelado la espera. La IA puede seguir trabajando en el servidor, y su respuesta se descarta.';
const LOADING_TABLE = 'Mirando quién se sienta a la mesa…';

const idOf = (issue: DraftIssue): string =>
  issue.field === 'level' ? `dossier-ai-level-${issue.index}` : `dossier-ai-${issue.field}`;

export function AiDraftPanel({ campaignId, begun, onDrafted, onCancel }: Props) {
  const words = begun ? COMPLETE : NEW;
  const { writer, seats, characters } = useServices();
  const run = useMemo(() => createDraftRun(writer, campaignId), [writer, campaignId]);
  const [form, setForm] = useState<DraftForm | null>(null);
  const [request, setRequest] = useState('');
  const [issue, setIssue] = useState<DraftIssue | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [working, setWorking] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let current = true;
    Promise.all([seats.list(campaignId), characters.list()]).then(([listed, owned]) => {
      if (!current) return;
      setForm(defaultParty(listed.ok ? listed.value : [], owned.ok ? owned.value.characters : []));
    });
    return () => {
      current = false;
    };
  }, [seats, characters, campaignId]);

  useEffect(() => () => run.cancel(), [run]);

  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => setSeconds((now) => now + 1), 1000);
    return () => clearInterval(timer);
  }, [working]);

  const edit = (next: (form: DraftForm) => DraftForm) => {
    setIssue(null);
    setForm((now) => next(now as DraftForm));
  };

  const suggest = (text: string) => {
    setIssue(null);
    setRequest(text);
    focusField('dossier-ai-request');
  };

  const submit = async (event: Event) => {
    event.preventDefault();
    if (run.busy || form === null) return;
    const checked = checkDraft(request, form, begun !== undefined);
    if (!checked.ok) {
      setIssue(checked.issue);
      focusField(idOf(checked.issue));
      return;
    }
    const sent = begun?.();
    const readable = sent && parseUnfinishedDossier(sent);
    if (readable?.ok === false) {
      setFailure(cannotCompleteMessage(readable.issue));
      return;
    }
    setFailure(null);
    setCancelled(false);
    setSeconds(0);
    setWorking(true);
    const outcome = await run.start({ ...checked.value, ...(sent && { dossier: sent }) });
    if (outcome === null || outcome.kind === 'ignored') return;
    setWorking(false);
    if (outcome.kind === 'drafted') onDrafted(outcome.dossier, sent);
    else setFailure(writerErrorMessage(outcome.failure));
  };

  const cancel = () => {
    if (!working) {
      onCancel();
      return;
    }
    run.cancel();
    setWorking(false);
    setCancelled(true);
  };

  const flourish = flourishAt(seconds);
  const message = (field: DraftIssue['field'], index?: number) =>
    issue?.field === field && (index === undefined || (issue as { index?: number }).index === index)
      ? issue.message
      : null;
  const problem = (field: DraftIssue['field'], index?: number) => {
    const text = message(field, index);
    return text ? { 'aria-invalid': 'true' as const } : {};
  };

  return (
    <section class="dossier-ai" aria-labelledby="dossier-ai-title">
      <h3 id="dossier-ai-title" tabIndex={-1}>
        {words.title}
      </h3>
      <p>{words.lead}</p>
      <form class="form" noValidate aria-busy={working} onSubmit={submit}>
        <div class="field">
          <label for="dossier-ai-request">{words.request}</label>
          <small id="dossier-ai-request-hint" class="dossier-hint">
            Hasta {MAX_REQUEST_LENGTH} caracteres. Lleva {[...request].length}.
          </small>
          <textarea
            id="dossier-ai-request"
            rows={3}
            maxLength={MAX_REQUEST_LENGTH}
            value={request}
            readOnly={working}
            autocomplete="off"
            aria-required={begun ? undefined : 'true'}
            aria-describedby={`dossier-ai-request-hint${message('request') ? ' dossier-ai-request-error' : ''}`}
            {...problem('request')}
            onInput={(event) => {
              setIssue(null);
              setRequest(event.currentTarget.value);
            }}
          />
          {message('request') ? (
            <p id="dossier-ai-request-error" class="field-error">
              {message('request')}
            </p>
          ) : null}
        </div>
        {begun ? null : (
          <fieldset class="dossier-ai-ideas">
            <legend>¿Sin ideas? Prueba con una, o inventa tu propio mundo:</legend>
            {SUGGESTIONS.map((text) => (
              <button
                key={text}
                type="button"
                class="button button-quiet"
                aria-disabled={working ? 'true' : undefined}
                onClick={() => (working ? undefined : suggest(text))}
              >
                {text}
              </button>
            ))}
          </fieldset>
        )}
        {form === null ? (
          <p class="form-note">{LOADING_TABLE}</p>
        ) : (
          <fieldset class="dossier-ai-party">
            <legend>Jugadores y niveles</legend>
            <div class="field">
              <label for="dossier-ai-count">Jugadores</label>
              <input
                id="dossier-ai-count"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_PLAYERS}
                value={form.count}
                readOnly={working}
                aria-describedby={message('count') ? 'dossier-ai-count-error' : undefined}
                {...problem('count')}
                onInput={(event) => edit((now) => withCount(now, event.currentTarget.value))}
              />
              {message('count') ? (
                <p id="dossier-ai-count-error" class="field-error">
                  {message('count')}
                </p>
              ) : null}
            </div>
            {form.levels.map((level, index) => (
              <div class="field" key={index}>
                <label for={`dossier-ai-level-${index}`}>Nivel del jugador {index + 1}</label>
                <input
                  id={`dossier-ai-level-${index}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_CHARACTER_LEVEL}
                  value={level}
                  readOnly={working}
                  aria-describedby={
                    message('level', index) ? `dossier-ai-level-${index}-error` : undefined
                  }
                  {...problem('level', index)}
                  onInput={(event) =>
                    edit((now) => withLevel(now, index, event.currentTarget.value))
                  }
                />
                {message('level', index) ? (
                  <p id={`dossier-ai-level-${index}-error`} class="field-error">
                    {message('level', index)}
                  </p>
                ) : null}
              </div>
            ))}
          </fieldset>
        )}
        <div class="dossier-ai-notices">
          <p class="form-status" role="status">
            {working ? WORKING_MESSAGE : cancelled ? CANCELLED : ''}
          </p>
          {working ? (
            <>
              <p class="form-note" aria-hidden="true">
                {flourish}
              </p>
              <p class="form-note">{WORKING_NOTE}</p>
            </>
          ) : null}
          {failure ? (
            <p class="form-error" role="alert">
              {failure}
            </p>
          ) : null}
        </div>
        <div class="dossier-actions">
          <button
            id="dossier-ai-submit"
            class="button"
            type="submit"
            aria-disabled={working || form === null ? 'true' : undefined}
          >
            {working ? words.working : words.submit}
          </button>
          <button id="dossier-ai-cancel" class="button button-quiet" type="button" onClick={cancel}>
            {working ? 'Cancelar la espera' : 'Cancelar'}
          </button>
        </div>
      </form>
    </section>
  );
}
