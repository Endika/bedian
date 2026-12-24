import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  decisionErrorMessage,
  EMPTY_BLOCK_MESSAGE,
  NO_BOARD_MESSAGE,
  NOTHING_LEFT_MESSAGE,
  proposalErrorMessage,
} from '../../application/ai/copilotMessages';
import type { Proposal } from '../../application/ai/proposals';
import { describeCall, describeReport, speakerOf } from '../../application/ai/proposalText';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import { MAX_INPUT_LENGTH } from '../../domain/campaign/proposal/proposalRequest';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';
import './copilot.css';

const REFRESH_MS = 5000;

type Busy = 'asking' | 'approving' | 'discarding';

type Draft = {
  proposalId: string;
  texts: readonly string[];
  /** A removed block keeps its text, so that undoing brings it back as it was. */
  removed: readonly boolean[];
};

type Props = {
  campaignId: string;
  /** Called once an approval went through: the turn it gave to the AI is asked for at once. */
  onApproved?: () => void;
};

/**
 * What the gm of a table with a copilot sees: the proposal of the narrator, which nobody else reads,
 * with its text open to correction. Approving it publishes the text to the table and runs what
 * comes with it; discarding it throws it away.
 */
export function CopilotPanel({ campaignId, onApproved }: Props) {
  const { copilot, board } = useServices();
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState<Busy | null>(null);
  const [notice, setNotice] = useState('');
  const [results, setResults] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const proposalRef = useRef<HTMLHeadingElement>(null);
  const askRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const reply = await copilot.pending(campaignId);
    if (reply.ok && busyRef.current === null) setProposal(reply.value);
  }, [copilot, campaignId]);

  useEffect(() => {
    load();
  }, [load]);
  const link = useLiveRefresh(campaignId, isNoticeOf('turn'), load);
  useRefreshWhileVisible(load, askEvery(link, REFRESH_MS));

  // A new proposal starts from its own text; the same one keeps what the gm has typed.
  const proposalId = proposal?.id ?? null;
  const current = draft && draft.proposalId === proposalId ? draft : null;
  const texts = current?.texts ?? proposal?.blocks.map((block) => block.text) ?? [];
  const removed = current?.removed ?? proposal?.blocks.map(() => false) ?? [];
  const focusId = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (focusId.current === null) return;
    document.getElementById(focusId.current)?.focus();
    focusId.current = null;
  });

  const setRemoved = (id: string, index: number, value: boolean) => {
    focusId.current = value ? `copilot-undo-${index}` : `copilot-text-${index}`;
    setDraft({
      proposalId: id,
      texts,
      removed: removed.map((was, at) => (at === index ? value : was)),
    });
  };

  const ask = async () => {
    if (busy) return;
    setBusy('asking');
    setError(null);
    setNotice('');
    setResults([]);
    const boards = await board.listBoards(campaignId);
    const active = boards.ok ? boards.value.find((candidate) => candidate.active) : undefined;
    if (!active) {
      setError(NO_BOARD_MESSAGE);
      setBusy(null);
      return;
    }
    const wanted = input.trim();
    const reply = await copilot.ask({
      campaignId,
      boardId: active.id,
      ...(wanted === '' ? {} : { input: wanted }),
    });
    busyRef.current = null;
    setBusy(null);
    if (!reply.ok) {
      setError(proposalErrorMessage(reply.error, reply.scope));
      return;
    }
    setInput('');
    const loaded = await copilot.pending(campaignId);
    if (loaded.ok) setProposal(loaded.value);
    setNotice('La propuesta está lista: revísala antes de que la vea la mesa.');
  };

  useEffect(() => {
    if (proposalId !== null && notice !== '') proposalRef.current?.focus();
  }, [proposalId]);

  const finish = (message: string, lines: readonly string[] = []) => {
    setProposal(null);
    setNotice(message);
    setResults(lines);
    askRef.current?.querySelector('textarea')?.focus();
  };

  const approve = async () => {
    if (busy || !proposal) return;
    if (removed.every(Boolean) && proposal.calls.length === 0) {
      setError(NOTHING_LEFT_MESSAGE);
      document.getElementById('copilot-undo-0')?.focus();
      return;
    }
    const empty = texts.findIndex((text, index) => !removed[index] && text.trim() === '');
    if (empty !== -1) {
      setError(EMPTY_BLOCK_MESSAGE);
      document.getElementById(`copilot-text-${empty}`)?.focus();
      return;
    }
    setBusy('approving');
    setError(null);
    const edited = texts.some(
      (text, index) => removed[index] || text !== proposal.blocks[index]?.text,
    );
    const reply = await copilot.approve({
      campaignId,
      proposalId: proposal.id,
      ...(edited ? { texts: texts.map((text, index) => (removed[index] ? null : text)) } : {}),
    });
    busyRef.current = null;
    setBusy(null);
    if (!reply.ok) {
      setError(decisionErrorMessage(reply.error, reply.scope));
      return;
    }
    finish('Publicado en la mesa.', reply.value.map(describeReport));
    onApproved?.();
  };

  const discard = async () => {
    if (busy || !proposal) return;
    setBusy('discarding');
    setError(null);
    const reply = await copilot.discard(proposal.id);
    busyRef.current = null;
    setBusy(null);
    if (!reply.ok) {
      setError(decisionErrorMessage(reply.error, reply.scope));
      return;
    }
    finish('Propuesta descartada.');
  };

  return (
    <section class="section copilot-panel" aria-labelledby="copilot-title">
      <h2 id="copilot-title">Propuestas del copiloto</h2>
      <p class="form-note" role="status">
        {notice}
      </p>
      <div role="alert">{error ? <p class="form-error">{error}</p> : null}</div>
      {results.length > 0 ? (
        <ul class="copilot-results" aria-label="Lo que ha pasado al aprobar">
          {results.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      ) : null}
      {proposal ? (
        <div class="copilot-proposal">
          <h3 ref={proposalRef} tabIndex={-1}>
            Propuesta pendiente
          </h3>
          {proposal.input ? <p class="form-note">Para: «{proposal.input}»</p> : null}
          <ol class="copilot-blocks">
            {proposal.blocks.map((block, index) => {
              const speech = block.kind === 'speech';
              return removed[index] ? (
                <li key={`${proposal.id}:${index}`} class="field copilot-removed">
                  <span id={`copilot-removed-${index}`}>
                    {speech ? 'Frase' : 'Párrafo'} {index + 1} {speech ? 'quitada' : 'quitado'}
                  </span>
                  <button
                    id={`copilot-undo-${index}`}
                    aria-describedby={`copilot-removed-${index}`}
                    class="button button-quiet"
                    type="button"
                    onClick={() => setRemoved(proposal.id, index, false)}
                  >
                    Deshacer
                  </button>
                </li>
              ) : (
                <li key={`${proposal.id}:${index}`} class="field">
                  <label for={`copilot-text-${index}`}>{speakerOf(block, proposal.names)}</label>
                  <textarea
                    id={`copilot-text-${index}`}
                    rows={speech ? 2 : 4}
                    value={texts[index]}
                    onInput={(event) => {
                      const value = event.currentTarget.value;
                      setDraft({
                        proposalId: proposal.id,
                        texts: texts.map((text, at) => (at === index ? value : text)),
                        removed,
                      });
                    }}
                  />
                  <button
                    class="button button-quiet"
                    type="button"
                    onClick={() => setRemoved(proposal.id, index, true)}
                  >
                    {speech ? 'Quitar esta frase' : 'Quitar este párrafo'}
                  </button>
                </li>
              );
            })}
          </ol>
          {proposal.calls.length > 0 ? (
            <>
              <h4>Se hará al aprobarla</h4>
              <ul class="copilot-calls">
                {proposal.calls.map((call) => (
                  <li key={call.id}>{describeCall(call, proposal.names)}</li>
                ))}
              </ul>
            </>
          ) : null}
          <div class="copilot-actions">
            <button
              class="button"
              type="button"
              aria-disabled={busy ? 'true' : undefined}
              onClick={approve}
            >
              Aprobar y publicar
            </button>
            <button
              class="button button-quiet"
              type="button"
              aria-disabled={busy ? 'true' : undefined}
              onClick={discard}
            >
              Descartar
            </button>
          </div>
        </div>
      ) : null}
      <div class="form" ref={askRef}>
        <div class="field">
          <label for="copilot-input">¿Qué ha pasado en la mesa?</label>
          <small id="copilot-input-hint" class="form-note">
            Opcional. Por ejemplo: «Ana intenta forzar la cerradura».
          </small>
          <textarea
            id="copilot-input"
            rows={2}
            value={input}
            maxLength={MAX_INPUT_LENGTH}
            aria-describedby="copilot-input-hint"
            onInput={(event) => setInput(event.currentTarget.value)}
          />
        </div>
        <button
          class="button"
          type="button"
          aria-disabled={busy ? 'true' : undefined}
          onClick={ask}
        >
          {busy === 'asking' ? 'Pensando…' : 'Pedir una propuesta'}
        </button>
      </div>
    </section>
  );
}
