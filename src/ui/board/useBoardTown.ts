import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  BEAT_MS,
  type BoardTown,
  chatterAt,
  QUIET_TOWN,
  withFaces,
} from '../../application/ambient/chatter';
import type { ViewAnswer } from '../../application/board/BoardGateway';
import type { Utterance } from '../../application/board/table/speechBubbles';
import { isTownspersonId } from '../../domain/ambient/Town';
import { useServices } from '../services/ServicesProvider';

/**
 * The people of a place on a board: the view with their faces, and what they are saying. They are asked for only when some
 * are there, and again when others come into sight. Without an answer they are pieces like any other.
 */
export function useBoardTown(boardId: string, given: ViewAnswer, quiet: boolean) {
  const { towns } = useServices();
  const [town, setTown] = useState<BoardTown>(QUIET_TOWN);
  const [saying, setSaying] = useState<Utterance | null>(null);
  const there = given.tokens
    .flatMap(({ ambientScript }) => (isTownspersonId(ambientScript) ? [ambientScript] : []))
    .sort()
    .join();

  useEffect(() => {
    if (there === '') return;
    let current = true;
    towns.onBoard(boardId).then((read) => {
      if (current && read.ok) setTown(read.value);
    });
    return () => {
      current = false;
    };
  }, [towns, boardId, there]);

  const view = useMemo(() => ({ ...given, tokens: withFaces(given.tokens, town) }), [given, town]);

  const latest = useRef(view.tokens);
  latest.current = view.tokens;
  const talking = !quiet && there !== '' && town !== QUIET_TOWN;
  useEffect(() => {
    if (!talking) return;
    let timer: ReturnType<typeof setTimeout>;
    const waitForBeat = () => {
      timer = setTimeout(
        () => {
          setSaying(chatterAt(Date.now(), town, latest.current));
          waitForBeat();
        },
        BEAT_MS - (Date.now() % BEAT_MS),
      );
    };
    waitForBeat();
    return () => clearTimeout(timer);
  }, [talking, town]);

  return { view, saying };
}
