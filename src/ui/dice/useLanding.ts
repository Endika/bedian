import { useEffect, useState } from 'preact/hooks';
import type { OpenRoll } from '../../application/dice/RollMessage';

/** How long the result stays over the board once the die has landed, and how long it then takes to fade. */
export const LINGER_MS = 1800;
export const FADE_MS = 500;

/** What has become of the die of a roll: whether it has landed and, over the board, whether it fades or is gone. */
export function useLanding(roll: OpenRoll | null, overlay: boolean) {
  const [landedId, setLandedId] = useState<string | null>(null);
  const [fadingId, setFadingId] = useState<string | null>(null);
  const [goneId, setGoneId] = useState<string | null>(null);

  useEffect(() => {
    if (!overlay || !roll || landedId !== roll.id) return;
    const { id } = roll;
    const fade = setTimeout(() => setFadingId(id), LINGER_MS);
    const gone = setTimeout(() => setGoneId(id), LINGER_MS + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, [overlay, roll, landedId]);

  const isOf = (id: string | null) => roll !== null && id === roll.id;
  return {
    landed: isOf(landedId),
    fading: overlay && isOf(fadingId),
    gone: overlay && isOf(goneId),
    land: setLandedId,
  };
}
