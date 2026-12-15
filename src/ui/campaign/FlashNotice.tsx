import { useEffect, useState } from 'preact/hooks';
import { takeFlash } from './flash';

export function FlashNotice() {
  const [message, setMessage] = useState('');
  useEffect(() => setMessage(takeFlash() ?? ''), []);
  return <div aria-live="polite">{message ? <p class="panel">{message}</p> : null}</div>;
}
