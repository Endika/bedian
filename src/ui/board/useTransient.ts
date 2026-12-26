import { useEffect, useState } from 'preact/hooks';

/** `seq` changes each time, so the same words are shown again. */
export function useTransient(text: string, seq: number, ms: number): string {
  const [expired, setExpired] = useState(-1);
  useEffect(() => {
    if (text === '') return;
    const timer = setTimeout(() => setExpired(seq), ms);
    return () => clearTimeout(timer);
  }, [text, seq, ms]);
  return expired === seq ? '' : text;
}
