import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { SecretAction, SecretsAnswer } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import { type FoundMark, foundMarks } from '../../application/board/secrets/foundMarks';
import { foundNotice, foundSummary } from '../../application/board/secrets/foundNotice';
import { hidingNotice } from '../../application/board/secrets/hidingNotice';
import {
  type SecretRow,
  secretRows,
  UNKNOWN_TOKEN,
} from '../../application/board/secrets/secretRows';
import { zoneCells } from '../../application/board/secrets/zoneCells';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { Cell } from '../../domain/board/edges';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import { useServices } from '../services/ServicesProvider';
import { useTransient } from './useTransient';

/** How long the notice of a find stays on screen; the screen reader has it already by then. */
const NOTICE_MS = 5000;

type Ask = { boardId: string; viewer: string; version: number; tick: number };
type Known = { boardId: string; viewer: string; answer: SecretsAnswer };

const NO_CELLS: readonly number[] = [];

const sameAsk = (a: Ask, b: Ask): boolean =>
  a.boardId === b.boardId && a.viewer === b.viewer && a.version === b.version && a.tick === b.tick;

export type Secrets = {
  /** What the tokens of the viewer just found, for a short while; empty when nothing is new. */
  notice: string;
  /** What they have found, in words for the description of the board. */
  summary: string;
  marks: readonly FoundMark[];
  /** The cells of the zone chosen in the panel. */
  focus: readonly Cell[];
  rows: readonly SecretRow[];
  /** Whether the answer is the game master's own, with the numbers. */
  numbers: boolean;
  panelOpen: boolean;
  /** The zone chosen in the panel. */
  chosenId: string | null;
  /** What went wrong with the last thing asked of a zone; empty when nothing did. */
  problem: string;
  /** Whether something asked of a zone is on its way. */
  busy: boolean;
  togglePanel(): void;
  choose(id: string | null): void;
  /** Asks the server to do something to a zone, and reads what the map hides again. */
  act(zoneId: string, action: SecretAction): void;
};

/**
 * What the map hides to the viewer, asked when the board is opened, when the viewer changes and when the
 * version of the board changes, never on a timer: one request at a time, and an answer to a viewer or a version
 * that is no longer the one on screen is thrown away. A request that fails leaves the board as it was, with no
 * word of it. A find is told only when the answer to the same viewer of the same board has a zone the last one had not.
 */
export function useSecrets(
  boardId: string,
  viewer: string,
  version: number,
  tokens: readonly BoardToken[],
  width: number,
  unit: DistanceUnit,
): Secrets {
  const { board } = useServices();
  const [known, setKnown] = useState<Known | null>(null);
  const [said, setSaid] = useState({ text: '', seq: 0 });
  const [panelOpen, setPanelOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const wanted = useRef<Ask>({ boardId, viewer, version, tick: asked });
  wanted.current = { boardId, viewer, version, tick: asked };
  const last = useRef<Known | null>(null);
  const running = useRef(false);
  const named = useRef(tokens);
  named.current = tokens;

  useEffect(() => {
    if (running.current) return;
    running.current = true;
    (async () => {
      let ask: Ask;
      do {
        ask = wanted.current;
        const reply = await board.secrets({ boardId: ask.boardId, viewer: ask.viewer });
        if (sameAsk(ask, wanted.current) && reply.ok && reply.value.version >= ask.version) {
          const before =
            last.current?.boardId === ask.boardId && last.current.viewer === ask.viewer
              ? last.current.answer
              : null;
          const text =
            foundNotice(before, reply.value) ??
            hidingNotice(
              before,
              reply.value,
              (id) => named.current.find((token) => token.id === id)?.label ?? UNKNOWN_TOKEN,
            );
          last.current = { boardId: ask.boardId, viewer: ask.viewer, answer: reply.value };
          setKnown(last.current);
          if (text !== null) setSaid((now) => ({ text, seq: now.seq + 1 }));
        }
      } while (!sameAsk(ask, wanted.current));
      running.current = false;
    })();
  }, [board, boardId, viewer, version, asked]);

  const answer =
    known !== null && known.boardId === boardId && known.viewer === viewer ? known.answer : null;
  const rows = useMemo(
    () => (answer ? secretRows(answer, tokens, unit) : []),
    [answer, tokens, unit],
  );
  const marks = useMemo(() => foundMarks(answer, width), [answer, width]);
  const cells = rows.find(({ id }) => id === chosen)?.cells ?? NO_CELLS;
  const focus = useMemo(() => zoneCells(cells, width), [cells, width]);
  const notice = useTransient(said.text, said.seq, NOTICE_MS);
  return {
    notice,
    summary: foundSummary(answer, width),
    marks,
    focus,
    rows,
    numbers: answer?.view === 'gm',
    panelOpen,
    chosenId: chosen,
    problem,
    busy,
    togglePanel: () => setPanelOpen((open) => !open),
    choose: setChosen,
    act(zoneId, action) {
      setBusy(true);
      setProblem('');
      board.secretAct({ boardId, zoneId, action }).then((reply) => {
        setBusy(false);
        if (reply.ok) setAsked((count) => count + 1);
        else setProblem(boardFailureMessage(reply));
      });
    },
  };
}
