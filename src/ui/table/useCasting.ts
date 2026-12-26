import { useRef, useState } from 'preact/hooks';
import { castErrorMessage, castText } from '../../application/rest/castTexts';
import type { Casting } from '../pages/characters/sheet/blocks';
import { useServices } from '../services/ServicesProvider';

/** After one of these the spell may have been cast: asking again with the same key casts it once. */
const UNSURE: readonly string[] = ['network', 'unknown', 'unavailable'];

/**
 * Casts the spells of a character of the person at a table, and says what came of it. The sheet is read again after a
 * spell and goes back to its top, so `note` is for whoever shows the sheet to say it there.
 */
export function useCasting(
  campaignId: string,
  characterId: string,
  onCast: () => void,
): Casting & { readonly note: string | null } {
  const { rest } = useServices();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<{ key: string; of: string } | null>(null);
  const run = async ({ id, name }: { id: string; name: string }, level: number) => {
    setBusy(true);
    setNote(null);
    setError(null);
    const of = `${id}:${level}`;
    const { key } = attempt.current?.of === of ? attempt.current : { key: crypto.randomUUID() };
    attempt.current = { key, of };
    const done = await rest.cast({ campaignId, characterId, requestKey: key, spellId: id, level });
    setBusy(false);
    if (done.ok || !UNSURE.includes(done.error)) attempt.current = null;
    if (done.ok) {
      setNote(castText(name));
      onCast();
    } else {
      setError(castErrorMessage(done.error));
    }
  };
  return { busy, note, error, cast: (spell, level) => void run(spell, level) };
}
