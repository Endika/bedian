import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RestMember, RestPreview } from '../../application/rest/RestGateway';
import {
  blockedText,
  dayLabel,
  endDayLabel,
  memberText,
  REST_BUSY,
  REST_CANCEL,
  REST_INTRO,
  REST_LOADING,
  REST_TITLE,
  restErrorMessage,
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

const takesPart = ({ kind }: RestMember): boolean => kind === 'rests' || kind === 'wakes';

type Loaded = { preview: RestPreview } | { error: string } | null;

/** Who recovers what if the day ends now, with the way to leave someone out, and the button that ends it. */
export function RestDialog({ campaignId, onRested, onCancel }: Props) {
  const { rest } = useServices();
  const [loaded, setLoaded] = useState<Loaded>(null);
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
  const chosen = useMemo(
    () =>
      (preview?.members ?? []).filter((member) => member.chosen && !left.has(member.characterId)),
    [preview, left],
  );
  const blocked = blockedText(chosen);
  const rested = chosen.filter(takesPart);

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
        <p id="rest-body">{REST_INTRO}</p>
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
              const can = member.kind !== 'out' && member.kind !== 'unreadable';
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
                    <strong>{member.name}</strong> {memberText(member)}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {preview !== null && rested.length > 0 && blocked === null ? (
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
            {busy ? REST_BUSY : preview === null ? REST_TITLE : endDayLabel(preview.day)}
          </button>
        </div>
      </div>
    </div>
  );
}
