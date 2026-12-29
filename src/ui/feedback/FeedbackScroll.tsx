import { useState } from 'preact/hooks';
import { type Moment, momentOf } from '../../application/feedback/moment';
import { useServices } from '../services/ServicesProvider';
import { FeedbackLetter } from './FeedbackLetter';
import { ScrollArt } from './ScrollArt';
import './feedback.css';

const LABEL = 'Enviar un mensaje';

export function FeedbackScroll() {
  const { recorder } = useServices();
  const [moment, setMoment] = useState<Moment | null>(null);

  /** As it was when the person noticed, not after writing about it. */
  const open = () =>
    setMoment(
      momentOf(
        {
          path: location.pathname,
          version: __APP_VERSION__,
          browser: navigator.userAgent,
          screen: { width: innerWidth, height: innerHeight },
          at: new Date().toISOString(),
        },
        recorder.seen(),
      ),
    );

  return (
    <>
      <button type="button" class="feedback-scroll" aria-label={LABEL} title={LABEL} onClick={open}>
        <ScrollArt size={40} />
        <span class="feedback-scroll-label">{LABEL}</span>
      </button>
      {moment ? <FeedbackLetter moment={moment} onClose={() => setMoment(null)} /> : null}
    </>
  );
}
