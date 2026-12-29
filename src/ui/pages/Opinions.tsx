import { useEffect, useState } from 'preact/hooks';
import { PARTY_VIEWER } from '../../application/board/table/viewpoints';
import type { Opinion } from '../../application/feedback/FeedbackGateway';
import { feedbackErrorMessage, KIND_LABELS } from '../../application/feedback/messages';
import { readMoment, type ToldMoment } from '../../application/feedback/readMoment';
import { useSessionState } from '../auth/SessionProvider';
import { SeenBoard } from '../feedback/SeenBoard';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { ConfirmDialog } from './characters/ConfirmDialog';
import { NotFound } from './NotFound';
import './characters/sheet/sheet.css';
import './opinions.css';

const SEEN_AS: Readonly<Record<string, string>> = { gm: 'el máster', [PARTY_VIEWER]: 'el grupo' };

const whenOf = (iso: string): string =>
  new Date(iso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'medium' });

const timeOf = (iso: string): string => new Date(iso).toLocaleTimeString('es');

function MomentDetail({ moment }: { moment: ToldMoment }) {
  const { view, round, diary, calls, errors, screen } = moment;
  return (
    <>
      <dl class="opinion-facts">
        <dt>Página</dt>
        <dd>{moment.path}</dd>
        <dt>Versión</dt>
        <dd>{moment.version}</dd>
        <dt>Pantalla</dt>
        <dd>
          {screen.width} × {screen.height}
        </dd>
        <dt>Navegador</dt>
        <dd>{moment.browser}</dd>
        {view ? (
          <>
            <dt>Tablero</dt>
            <dd>
              Cambio {view.version}, visto como {SEEN_AS[view.viewer] ?? 'una persona'}
            </dd>
          </>
        ) : null}
        {round === null ? null : (
          <>
            <dt>Asalto</dt>
            <dd>{round}</dd>
          </>
        )}
      </dl>
      {view ? <SeenBoard view={view} /> : null}
      {diary.length > 0 ? (
        <>
          <h3>El diario hasta ese momento</h3>
          <ol class="opinion-lines">
            {diary.map(({ seq, text }) => (
              <li key={seq}>{text}</li>
            ))}
          </ol>
        </>
      ) : null}
      <h3>Lo último que hizo la web</h3>
      <ol class="opinion-lines">
        {calls.map((call, index) => (
          <li key={index} data-failed={call.status === 0 || call.status >= 400}>
            {timeOf(call.at)} · {call.what} {call.action} · {call.status} · {call.ms} ms{' '}
            {call.error}
          </li>
        ))}
      </ol>
      {errors.length > 0 ? (
        <>
          <h3>Errores del navegador</h3>
          <ol class="opinion-lines">
            {errors.map((error, index) => (
              <li key={index}>
                {timeOf(error.at)} · {error.text}
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </>
  );
}

type ItemProps = { opinion: Opinion; onSettle(): void; onRemove(): void };

function OpinionItem({ opinion, onSettle, onRemove }: ItemProps) {
  const [open, setOpen] = useState(false);
  const moment = open ? readMoment(opinion.moment) : null;
  return (
    <li class="panel opinion" data-settled={opinion.settled}>
      <p class="opinion-head">
        <strong>{KIND_LABELS[opinion.kind]}</strong>
        <time dateTime={opinion.createdAt}>{whenOf(opinion.createdAt)}</time>
        {opinion.settled ? <span>Resuelto</span> : null}
      </p>
      <p class="opinion-message">{opinion.message}</p>
      <div class="opinion-actions">
        {opinion.moment === null ? (
          <span>Prefirió no enviar lo que tenía en pantalla.</span>
        ) : (
          <button
            type="button"
            class="button button-quiet"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Ocultar el momento' : 'Ver el momento'}
          </button>
        )}
        <button type="button" class="button button-quiet" onClick={onSettle}>
          {opinion.settled ? 'Volver a abrir' : 'Marcar como resuelto'}
        </button>
        {opinion.settled ? (
          <button type="button" class="button button-quiet" onClick={onRemove}>
            Borrar
          </button>
        ) : null}
      </div>
      {!open ? null : moment ? (
        <MomentDetail moment={moment} />
      ) : (
        <p>Lo que se envió no se puede leer.</p>
      )}
    </li>
  );
}

/** For anyone else it is a page that does not exist; the database decides who reads. */
export function Opinions() {
  const { feedback } = useServices();
  const { session, ready } = useSessionState();
  const userId = session?.userId;
  const [reader, setReader] = useState<boolean | null>(null);
  const [opinions, setOpinions] = useState<readonly Opinion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Opinion | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!userId) {
      setReader(false);
      return;
    }
    void feedback.isReader().then(async (answer) => {
      const reads = answer.ok && answer.value;
      setReader(reads);
      if (!reads) return;
      const listed = await feedback.list();
      if (listed.ok) setOpinions(listed.value);
      else setError(feedbackErrorMessage(listed.error));
    });
  }, [feedback, ready, userId]);

  const settle = async ({ id, settled }: Opinion) => {
    const answer = await feedback.settle(id, !settled);
    setError(answer.ok ? null : feedbackErrorMessage(answer.error));
    if (answer.ok)
      setOpinions(
        (all) =>
          all?.map((known) => (known.id === id ? { ...known, settled: !settled } : known)) ?? null,
      );
  };

  const keep = () => {
    setRemoving(null);
    setRemoveError(null);
  };

  const remove = async ({ id }: Opinion) => {
    setBusy(true);
    const answer = await feedback.remove(id);
    setBusy(false);
    if (!answer.ok) {
      setRemoveError(feedbackErrorMessage(answer.error));
      return;
    }
    keep();
    setOpinions((all) => all?.filter((known) => known.id !== id) ?? null);
  };

  if (reader === null) return <PageHeader title="Un momento…" />;
  if (!reader) return <NotFound />;
  const waiting = opinions?.filter(({ settled }) => !settled).length;
  return (
    <>
      <PageHeader
        title="Opiniones"
        {...(waiting === undefined ? {} : { lead: `Sin resolver: ${waiting}` })}
      />
      <div role="alert">{error ? <p class="panel">{error}</p> : null}</div>
      {opinions?.length === 0 ? <p>Todavía no ha llegado ningún mensaje.</p> : null}
      <ul class="opinions">
        {opinions?.map((opinion) => (
          <OpinionItem
            key={opinion.id}
            opinion={opinion}
            onSettle={() => settle(opinion)}
            onRemove={() => setRemoving(opinion)}
          />
        ))}
      </ul>
      {removing ? (
        <ConfirmDialog
          id="remove-opinion"
          title="¿Borrar este mensaje?"
          body="Se borra para siempre, con lo que se veía en pantalla. No se puede deshacer."
          confirmLabel="Borrar"
          cancelLabel="Conservar"
          busy={busy}
          error={removeError}
          onConfirm={() => remove(removing)}
          onCancel={keep}
        />
      ) : null}
    </>
  );
}
