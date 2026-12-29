import { useEffect, useState } from 'preact/hooks';
import type { Waiting } from '../../application/table/turnBanner';

/** The seconds are counted here from the first sight of what is being done. */
export function Thinking({ text, step }: Waiting) {
  const [seconds, setSeconds] = useState(0);
  // Another deed or step starts the count again.
  useEffect(() => {
    setSeconds(0);
    const timer = setInterval(() => setSeconds((passed) => passed + 1), 1000);
    return () => clearInterval(timer);
  }, [text, step]);
  return (
    <p class="chat-thinking" aria-hidden="true">
      <span class="chat-thinking-dots">
        <span />
        <span />
        <span />
      </span>
      <span>{text.replace('…', '')}</span>
      <small>{[...(step === null ? [] : [step]), `${seconds} s`].join(' · ')}</small>
    </p>
  );
}
