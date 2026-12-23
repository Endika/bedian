import { useEffect, useRef, useState } from 'preact/hooks';
import {
  type DayConditions,
  ORDINARY_DAY,
  type RestPreview,
  type RestResult,
  type Share,
} from '../../../application/rest/RestGateway';
import {
  askedFor,
  BLANK_FORM,
  type RestAsked,
  type RestForm,
  type RestOutlook,
  restAsked,
  restOutlook,
  restRequest,
} from '../../../application/rest/restForm';
import { restErrorMessage } from '../../../application/rest/restTexts';
import { useServices } from '../../services/ServicesProvider';

export type RestDesk = {
  form: RestForm;
  asked: RestAsked;
  /** What the server said last of the rest asked for, and what it comes to; null until it has said something. */
  read: { preview: RestPreview; outlook: RestOutlook } | null;
  /** Why the preview could not be read at all. */
  unread: string | null;
  error: string | null;
  busy: boolean;
  change(patch: Partial<RestForm>): void;
  toggle(characterId: string): void;
  changeDay(patch: Partial<DayConditions>): void;
  /** Says what somebody really had, or with null goes back to what the table works out. */
  correct(characterId: string, had: { food?: Share; water?: Share } | null): void;
  countNeeds(on: boolean): void;
  askSleepSaves(on: boolean): void;
  make(): void;
};

/** What is known after these is not that nothing happened: the request may have got there. */
const UNCERTAIN: readonly string[] = ['network', 'unknown', 'unavailable'];

export function useRest(campaignId: string, onRested: () => void): RestDesk {
  const { rest } = useServices();
  const [form, setForm] = useState(BLANK_FORM);
  const [preview, setPreview] = useState<RestPreview | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reads, setReads] = useState(0);
  const [seenRisk, setSeenRisk] = useState('');
  const known = useRef(false);
  // One key for what the person asks while the dialog is open: asking again after a failure that left it unknown is the same rest.
  const key = useRef(crypto.randomUUID());

  const asked = restAsked(form);
  const outlook = preview === null ? null : restOutlook(form, preview);
  const who = askedFor(form, preview)?.join(',');
  const { kind, days } = asked;
  const { conditions } = form;
  const change = (patch: Partial<RestForm>) => setForm((now) => ({ ...now, ...patch }));

  useEffect(() => {
    let current = true;
    rest.preview(campaignId, who?.split(',') ?? null, conditions, { kind, days }).then((read) => {
      if (!current) return;
      if (read.ok) {
        known.current = true;
        setPreview(read.value);
        setUnread(null);
      } else if (known.current) setError(restErrorMessage(read.error));
      else setUnread(restErrorMessage(read.error));
    });
    return () => {
      current = false;
    };
  }, [rest, campaignId, who, conditions, kind, days, reads]);

  // A confirmation is for the people who were at risk when it was given.
  const risk = outlook?.risk ?? '';
  if (seenRisk !== risk) {
    setSeenRisk(risk);
    change({ confirmed: false });
  }

  const send = async <T>(ask: () => Promise<RestResult<T>>): Promise<RestResult<T>> => {
    setBusy(true);
    setError(null);
    const done = await ask();
    setBusy(false);
    if (!done.ok) setError(restErrorMessage(done.error));
    return done;
  };

  /** Changes what the table counts, and reads the preview again from scratch. */
  const configure = async (
    ask: () => Promise<RestResult<unknown>>,
    patch: Partial<RestForm> = {},
  ) => {
    const done = await send(ask);
    if (!done.ok) return;
    known.current = false;
    setPreview(null);
    setUnread(null);
    change({ ...patch, confirmed: false });
    setReads((now) => now + 1);
  };

  return {
    form,
    asked,
    read: preview === null || outlook === null ? null : { preview, outlook },
    unread,
    error,
    busy,
    change,
    toggle: (characterId) =>
      setForm((now) => {
        const left = new Set(now.left);
        if (!left.delete(characterId)) left.add(characterId);
        return { ...now, left };
      }),
    changeDay: (patch) =>
      setForm((now) => ({ ...now, conditions: { ...now.conditions, ...patch } })),
    correct: (characterId, had) =>
      setForm((now) => {
        const { [characterId]: before, ...others } = now.conditions.corrections;
        const corrections =
          had === null ? others : { ...others, [characterId]: { ...before, ...had } };
        return { ...now, conditions: { ...now.conditions, corrections } };
      }),
    countNeeds: (on) =>
      configure(() => rest.setNeeds(campaignId, on ? 'count' : 'off'), {
        conditions: ORDINARY_DAY,
      }),
    askSleepSaves: (on) => configure(() => rest.setSleepSaves(campaignId, on)),
    async make() {
      if (preview === null || busy) return;
      const done = await send(() =>
        rest.apply(restRequest(form, preview, { campaignId, requestKey: key.current })),
      );
      if (done.ok) onRested();
      else if (!UNCERTAIN.includes(done.error)) key.current = crypto.randomUUID();
    },
  };
}
