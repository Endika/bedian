import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RestMember, RestMode, RestPreview } from '../../application/rest/RestGateway';
import {
  blockedText,
  dayLabel,
  finishLabel,
  INTERRUPTED_LABEL,
  KIND_LABELS,
  REST_BUSY,
  REST_CANCEL,
  REST_LOADING,
  REST_TITLE,
  restErrorMessage,
  restIntro,
  restMemberText,
  SPELLS_NOTE,
} from '../../application/rest/restTexts';
import { useModal } from '../layout/useModal';
import { useServices } from '../services/ServicesProvider';

type Props = {
  campaignId: string;
  /** Called with the day that begins once the rest is made. */
  onRested: () => void;
  onCancel: () => void;
};

type Loaded = { preview: RestPreview } | { error: string } | null;

/** Whether a member can be part of the rest: a long one that nothing interrupts is for all but the dead and the unreadable. */
const takesPart = ({ kind, short }: RestMember, full: boolean): boolean =>
  full ? kind === 'rests' || kind === 'wakes' : short?.starts === true;

/** Whether a member is one the person may choose at all, in any rest. */
const selectable = ({ kind }: RestMember): boolean => kind !== 'out' && kind !== 'unreadable';

/** Whether the server knows short rests: it says what each member would do in one. */
const knowsShort = ({ members }: RestPreview): boolean =>
  members.every(({ short }) => short !== null);

/** What the rest does for whom, with the way to leave someone out, the kind of rest, and the button that makes it. */
export function RestDialog({ campaignId, onRested, onCancel }: Props) {
  const { rest } = useServices();
  const [loaded, setLoaded] = useState<Loaded>(null);
  const [kind, setKind] = useState<RestMode>('long');
  const [interrupted, setInterrupted] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key for what the person asks while the dialog is open: asking again after a failure that left it unknown is the same rest.
  const key = useRef(crypto.randomUUID());
  const cancel = useRef<HTMLButtonElement>(null);
  const { box, onKeyDown } = useModal(cancel, onCancel);

  useEffect(() => {
    let current = true;
    rest.preview(campaignId, null).then((read) => {
      if (!current) return;
      setLoaded(read.ok ? { preview: read.value } : { error: restErrorMessage(read.error) });
    });
    return () => {
      current = false;
    };
  }, [rest, campaignId]);

  const preview = loaded !== null && 'preview' in loaded ? loaded.preview : null;
  const full = kind === 'long' && !interrupted;
  const chosen = useMemo(
    () =>
      (preview?.members ?? []).filter((member) => member.chosen && !left.has(member.characterId)),
    [preview, left],
  );
  const blocked = full ? blockedText(chosen) : null;
  const rested = chosen.filter((member) => takesPart(member, full));

  const toggle = (id: string) =>
    setLeft((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const confirm = async () => {
    if (preview === null || busy) return;
    setBusy(true);
    setError(null);
    const done = await rest.apply({
      campaignId,
      requestKey: key.current,
      day: preview.day,
      characterIds: left.size === 0 ? null : rested.map(({ characterId }) => characterId),
      kind,
      interrupted,
    });
    setBusy(false);
    if (done.ok) {
      onRested();
      return;
    }
    setError(restErrorMessage(done.error));
    // What is known after a failure is that nothing happened, except when the request may have got there.
    if (done.error !== 'network' && done.error !== 'unknown' && done.error !== 'unavailable') {
      key.current = crypto.randomUUID();
    }
  };

  return (
    <div class="dialog-backdrop">
      <div
        ref={box}
        class="dialog rest-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rest-title"
        aria-describedby="rest-body"
        onKeyDown={onKeyDown}
      >
        <h2 id="rest-title">
          {REST_TITLE}
          {preview === null ? '' : `: ${dayLabel(preview.day)}`}
        </h2>
        {preview !== null && knowsShort(preview) ? (
          <fieldset class="rest-kinds">
            <legend class="visually-hidden">Tipo de descanso</legend>
            {(['long', 'short'] as const).map((option) => (
              <label key={option} class="rest-kind">
                <input
                  type="radio"
                  name="rest-kind"
                  checked={kind === option}
                  onChange={() => setKind(option)}
                />
                {KIND_LABELS[option]}
              </label>
            ))}
          </fieldset>
        ) : null}
        <p id="rest-body">{restIntro(kind, interrupted)}</p>
        {loaded === null ? <p role="status">{REST_LOADING}</p> : null}
        {loaded !== null && 'error' in loaded ? (
          <p class="form-error" role="alert">
            {loaded.error}
          </p>
        ) : null}
        {preview === null ? null : (
          <ul class="rest-members">
            {preview.members.map((member) => {
              const id = `rest-${member.characterId}`;
              const can = full ? selectable(member) : takesPart(member, false);
              return (
                <li key={member.characterId} class={`rest-member rest-${member.kind}`}>
                  <input
                    id={id}
                    type="checkbox"
                    checked={member.chosen && can && !left.has(member.characterId)}
                    disabled={!can || !member.chosen}
                    onChange={() => toggle(member.characterId)}
                  />
                  <label for={id}>
                    <strong>{member.name}</strong> {restMemberText(member, kind, interrupted)}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {preview !== null && knowsShort(preview) ? (
          <label class="rest-interrupted">
            <input
              type="checkbox"
              checked={interrupted}
              onChange={() => setInterrupted((now) => !now)}
            />
            {INTERRUPTED_LABEL}
          </label>
        ) : null}
        {preview !== null && full && rested.length > 0 && blocked === null ? (
          <p class="rest-note">{SPELLS_NOTE}</p>
        ) : null}
        {blocked === null ? null : (
          <p class="form-error" role="alert">
            {blocked}
          </p>
        )}
        {error === null ? null : (
          <p class="form-error" role="alert">
            {error}
          </p>
        )}
        <div class="dialog-actions">
          <button type="button" class="button button-quiet" ref={cancel} onClick={onCancel}>
            {REST_CANCEL}
          </button>
          <button
            type="button"
            class="button"
            disabled={busy || preview === null || blocked !== null || rested.length === 0}
            onClick={confirm}
          >
            {busy
              ? REST_BUSY
              : preview === null
                ? REST_TITLE
                : finishLabel(kind, interrupted, preview.day)}
          </button>
        </div>
      </div>
    </div>
  );
}
