import { useEffect, useState } from 'preact/hooks';

/**
 * What is said, for `ms` milliseconds after it was said: `seq` changes each time something is said, so
 * that the same words said again are shown again.
 */
export function useTransient(text: string, seq: number, ms: number): string {
  const [expired, setExpired] = useState(-1);
  useEffect(() => {
    if (text === '') return;
    const timer = setTimeout(() => setExpired(seq), ms);
    return () => clearTimeout(timer);
  }, [text, seq, ms]);
  return expired === seq ? '' : text;
}
