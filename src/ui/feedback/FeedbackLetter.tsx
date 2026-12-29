import { useRef, useState } from 'preact/hooks';
import {
  FEEDBACK_KINDS,
  type FeedbackKind,
  MAX_FEEDBACK_LENGTH,
} from '../../application/feedback/FeedbackGateway';
import { feedbackErrorMessage, KIND_LABELS } from '../../application/feedback/messages';
import type { Moment } from '../../application/feedback/moment';
import { useModal } from '../layout/useModal';
import { useServices } from '../services/ServicesProvider';
import { RavenArt, ScrollArt } from './ScrollArt';

type Props = { moment: Moment; onClose(): void };

export function FeedbackLetter({ moment, onClose }: Props) {
  const { feedback } = useServices();
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [text, setText] = useState('');
  const [withMoment, setWithMoment] = useState(true);
  const [state, setState] = useState<'writing' | 'sending' | 'sent'>('writing');
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const { box, onKeyDown } = useModal(area, onClose);

  const send = async (event: Event) => {
    event.preventDefault();
    if (text.trim() === '' || state === 'sending') return;
    setState('sending');
    setError(null);
    const answer = await feedback.send(kind, text, withMoment ? moment : null);
    if (answer.ok) {
      setState('sent');
      done.current?.focus();
    } else {
      setState('writing');
      setError(feedbackErrorMessage(answer.error));
    }
  };

  return (
    <div class="feedback-scrim">
      <div
        ref={box}
        class="feedback-letter"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        onKeyDown={onKeyDown}
      >
        <div class="feedback-paper">
          {state === 'sent' ? (
            <div class="feedback-sent" role="status">
              <ScrollArt size={112} />
              <RavenArt />
              <h2 id="feedback-title">Tu mensaje va de camino</h2>
              <p>El cuervo ya ha salido. Gracias por escribir.</p>
            </div>
          ) : (
            <form onSubmit={send}>
              <h2 id="feedback-title">Enviar un mensaje</h2>
              <fieldset class="feedback-kinds">
                <legend class="visually-hidden">Qué quieres contar</legend>
                {FEEDBACK_KINDS.map((option) => (
                  <label key={option}>
                    <input
                      type="radio"
                      name="feedback-kind"
                      checked={kind === option}
                      onChange={() => setKind(option)}
                    />
                    <span>{KIND_LABELS[option]}</span>
                  </label>
                ))}
              </fieldset>
              <label class="feedback-text">
                <span>Cuéntalo con tus palabras</span>
                <textarea
                  ref={area}
                  rows={5}
                  maxLength={MAX_FEEDBACK_LENGTH}
                  value={text}
                  onInput={(event) => setText(event.currentTarget.value)}
                />
              </label>
              <label class="feedback-moment">
                <input
                  type="checkbox"
                  checked={withMoment}
                  onChange={() => setWithMoment(!withMoment)}
                />
                <span>
                  Enviar también lo que tenía en pantalla
                  <small>
                    La página, tu navegador y, si estás en una mesa, el tablero y el diario tal y
                    como los ves. Solo lo lee quien hace Bedian.
                  </small>
                </span>
              </label>
              <div role="alert">{error ? <p class="feedback-error">{error}</p> : null}</div>
              <button
                type="submit"
                class="cta"
                aria-disabled={text.trim() === '' || state === 'sending'}
              >
                {state === 'sending' ? 'Sellando…' : 'Sellar y enviar'}
              </button>
            </form>
          )}
          <button ref={done} type="button" class="feedback-close" onClick={onClose}>
            {state === 'sent' ? 'Volver' : 'Dejarlo'}
          </button>
        </div>
      </div>
    </div>
  );
}
