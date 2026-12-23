import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type ChatLine, type Opened, toChatLines } from '../../application/gamelog/chatLines';
import type { GameActor } from '../../application/gamelog/GameEvent';
import { useServices } from '../services/ServicesProvider';
import type { GameLogView } from './useGameLog';

/** The record of the table in lines. A hidden roll that this reader may read (the gm for the gm's, the roller for their own) is shown open to them. */
export function useChatLines(
  events: GameLogView['events'],
  whoOf: (actor: GameActor) => string,
  tokens: readonly { id: string; label: string }[],
  asGm: boolean,
): readonly ChatLine[] {
  const { dice } = useServices();
  const [secrets, setSecrets] = useState<Readonly<Record<string, Opened>>>({});
  const asked = useRef(new Set<string>());
  const tokenName = useCallback(
    (id: string) => tokens.find((token) => token.id === id)?.label,
    [tokens],
  );
  const lines = useMemo(
    () => toChatLines(events, whoOf, secrets, tokenName, asGm),
    [events, whoOf, secrets, tokenName, asGm],
  );

  useEffect(() => {
    for (const line of lines) {
      if (line.kind !== 'roll' || !line.sealed || asked.current.has(line.rollId)) continue;
      asked.current.add(line.rollId);
      dice.readSecret(line.rollId).then((read) => {
        if (read.ok && read.value) {
          const { total, success } = read.value.result;
          setSecrets((held) => ({ ...held, [line.rollId]: { total, success } }));
        }
      });
    }
  }, [lines, dice]);

  return lines;
}
