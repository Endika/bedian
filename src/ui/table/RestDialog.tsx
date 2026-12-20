import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type DayConditions,
  type NeedsDiner,
  ORDINARY_DAY,
  type RestMember,
  type RestMode,
  type RestPreview,
  type Share,
} from '../../application/rest/RestGateway';
import {
  blockedText,
  DEATH_CONFIRM,
  dayLabel,
  dinerText,
  FOOD_HERE_LABEL,
  failNote,
  fateText,
  finishLabel,
  foodLabel,
  INTERRUPTED_LABEL,
  JOURNEY_DAYS_LABEL,
  JOURNEY_SLEEP_LABEL,
  journeyHeadline,
  journeyLines,
  KIND_LABELS,
  missingText,
  NEEDS_CHANGE,
  NEEDS_OFF_TEXT,
  NEEDS_ON_NOTE,
  NEEDS_RESET,
  NEEDS_TITLE,
  NEEDS_TURN_OFF,
  NEEDS_TURN_ON,
  type Plan,
  REST_BUSY,
  REST_CANCEL,
  REST_LOADING,
  REST_TITLE,
  restErrorMessage,
  restIntro,
  restMemberText,
  riskOf,
  SHARE_LABELS,
  SLEEP_OFF_TEXT,
  SLEEP_ON_NOTE,
  SLEEP_TITLE,
  SLEEP_TURN_OFF,
  SLEEP_TURN_ON,
  SPELLS_NOTE,
  sleepDinerText,
  WATER_NEAR_LABEL,
  waterLabel,
} from '../../application/rest/restTexts';
import { MAX_JOURNEY_DAYS } from '../../domain/mechanics/RestPolicy';
import { useModal } from '../layout/useModal';
import { useServices } from '../services/ServicesProvider';

type Props = {
  campaignId: string;
  /** Called with the day that begins once the rest is made. */
  onRested: () => void;
  onCancel: () => void;
};

type Loaded = { preview: RestPreview } | { error: string } | null;

const PLANS: readonly Plan[] = ['long', 'short', 'journey'];

/** The days a person typed, or null when they are not a day count a journey can have. */
const daysOf = (text: string): number | null => {
  const days = Number(text);
  return text.trim() !== '' && Number.isInteger(days) && days >= 1 && days <= MAX_JOURNEY_DAYS
    ? days
    : null;
};

type Corrections = DayConditions['corrections'];

/** Whether a member can be part of the rest: a long one that nothing interrupts is for all but the dead and the unreadable. */
const takesPart = ({ kind, short }: RestMember, full: boolean): boolean =>
  full ? kind === 'rests' || kind === 'wakes' : short?.starts === true;

/** Whether a member is one the person may choose at all, in any rest. */
const selectable = ({ kind }: RestMember): boolean => kind !== 'out' && kind !== 'unreadable';

/** Whether the server knows short rests: it says what each member would do in one. */
const knowsShort = ({ members }: RestPreview): boolean =>
  members.every(({ short }) => short !== null);

const SHARES = Object.keys(SHARE_LABELS) as Share[];

/** What the game master may say somebody really ate or drank, for each of them. */
function Corrector({
  diner,
  name,
  onChange,
}: {
  diner: NeedsDiner;
  name: string;
  onChange: (change: { food?: Share; water?: Share }) => void;
}) {
  return (
    <div class="rest-correct">
      {(['food', 'water'] as const).map((what) => (
        <label key={what}>
          {what === 'food' ? foodLabel(name) : waterLabel(name)}
          <select
            value={diner[what]}
            onChange={(event) => onChange({ [what]: event.currentTarget.value as Share })}
          >
            {SHARES.map((share) => (
              <option key={share} value={share}>
                {SHARE_LABELS[share]}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}

/** What the rest does for whom, with the way to leave someone out, the kind of rest, and the button that makes it. */
export function RestDialog({ campaignId, onRested, onCancel }: Props) {
  const { rest } = useServices();
  const [loaded, setLoaded] = useState<Loaded>(null);
  // What the server said last: what the rest does for each one changes with what is asked.
  const [latest, setLatest] = useState<RestPreview | null>(null);
  const [plan, setPlan] = useState<Plan>('long');
  const [daysText, setDaysText] = useState('3');
  const [sleeps, setSleeps] = useState(true);
  const [interruptedOn, setInterruptedOn] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [foodHere, setFoodHere] = useState(ORDINARY_DAY.foodHere);
  const [waterNear, setWaterNear] = useState(ORDINARY_DAY.waterNear);
  const [corrections, setCorrections] = useState<Corrections>(ORDINARY_DAY.corrections);
  const [changing, setChanging] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [seenRisk, setSeenRisk] = useState('');
  const [reads, setReads] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key for what the person asks while the dialog is open: asking again after a failure that left it unknown is the same rest.
  const key = useRef(crypto.randomUUID());
  const based = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const { box, onKeyDown } = useModal(cancel, onCancel);

  const preview = loaded !== null && 'preview' in loaded ? latest : null;
  const journeying = plan === 'journey';
  const typedDays = daysOf(daysText);
  const nights = journeying ? (typedDays ?? 1) : 1;
  const kind: RestMode = journeying && !sleeps ? 'sleepless' : plan === 'short' ? 'short' : 'long';
  const interrupted = interruptedOn && !journeying;
  const full = kind !== 'short' && !interrupted;
  const needs = preview?.needs ?? null;
  const sleep = preview?.sleep ?? null;
  const journey = journeying ? (preview?.journey ?? null) : null;
  const chosen = useMemo(
    () =>
      (preview?.members ?? []).filter((member) => member.chosen && !left.has(member.characterId)),
    [preview, left],
  );
  const blocked = full ? blockedText(chosen) : null;
  const rested = chosen.filter((member) => takesPart(member, full));
  const counting = needs?.mode === 'count';
  // Who the day of food and water is worked out for: everyone, or those that are not left out.
  const askedFor =
    left.size > 0
      ? chosen
          .filter((member) => takesPart(member, true))
          .map(({ characterId }) => characterId)
          .join(',')
      : '';
  const conditions = useMemo<DayConditions>(
    () => ({ foodHere, waterNear, corrections }),
    [foodHere, waterNear, corrections],
  );

  useEffect(() => {
    let current = true;
    rest
      .preview(campaignId, askedFor === '' ? null : askedFor.split(','), conditions, {
        kind,
        days: nights,
      })
      .then((read) => {
        if (!current) return;
        if (read.ok) {
          setLatest(read.value);
          based.current = true;
          setLoaded((now) => (now !== null && 'preview' in now ? now : { preview: read.value }));
        } else if (based.current) setError(restErrorMessage(read.error));
        else setLoaded({ error: restErrorMessage(read.error) });
      });
    return () => {
      current = false;
    };
  }, [rest, campaignId, askedFor, conditions, kind, nights, reads]);

  const toggle = (id: string) =>
    setLeft((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const correct = (id: string, change: { food?: Share; water?: Share }) =>
    setCorrections((now) => ({ ...now, [id]: { ...now[id], ...change } }));

  const nameOf = (id: string) => preview?.members.find((m) => m.characterId === id)?.name ?? '';
  const dinerOf = (id: string) =>
    needs?.mode === 'count'
      ? needs.diners.find(({ characterId }) => characterId === id)
      : undefined;
  const risk = full ? riskOf(needs, sleep, journey) : '';
  const deadly = risk !== '';
  // A journey that stops before the risk can go as far as that without anybody accepting a death.
  const safeDays =
    journey !== null && journey.stop !== null && journey.days > 0 ? journey.days : null;
  const accepting = deadly && confirmed;
  const stopped = !accepting && safeDays !== null;
  const going = stopped ? safeDays : nights;
  // A confirmation is for the people who were at risk when it was given.
  if (seenRisk !== risk) {
    setSeenRisk(risk);
    setConfirmed(false);
  }

  /** Reads the preview again from scratch, after the game master changed what the table counts. */
  const reread = () => {
    based.current = false;
    setLoaded(null);
    setLatest(null);
    setConfirmed(false);
    setReads((now) => now + 1);
  };

  const count = async (mode: 'off' | 'count') => {
    setBusy(true);
    setError(null);
    const done = await rest.setNeeds(campaignId, mode);
    setBusy(false);
    if (!done.ok) {
      setError(restErrorMessage(done.error));
      return;
    }
    setFoodHere(ORDINARY_DAY.foodHere);
    setWaterNear(ORDINARY_DAY.waterNear);
    setCorrections(ORDINARY_DAY.corrections);
    reread();
  };

  const asking = async (on: boolean) => {
    setBusy(true);
    setError(null);
    const done = await rest.setSleepSaves(campaignId, on);
    setBusy(false);
    if (!done.ok) {
      setError(restErrorMessage(done.error));
      return;
    }
    reread();
  };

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
      days: going,
      interrupted,
      conditions: counting ? conditions : ORDINARY_DAY,
      confirmDeaths: accepting,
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

  const missing = needs?.mode === 'count' ? missingText(needs.missing) : null;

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
            {PLANS.map((option) => (
              <label key={option} class="rest-kind">
                <input
                  type="radio"
                  name="rest-kind"
                  checked={plan === option}
                  onChange={() => setPlan(option)}
                />
                {KIND_LABELS[option]}
              </label>
            ))}
          </fieldset>
        ) : null}
        {journeying && preview !== null && knowsShort(preview) ? (
          <div class="rest-journey-setup">
            <label class="rest-days">
              {JOURNEY_DAYS_LABEL}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_JOURNEY_DAYS}
                value={daysText}
                aria-invalid={typedDays === null}
                onInput={(event) => setDaysText(event.currentTarget.value)}
              />
            </label>
            <label class="rest-kind">
              <input type="checkbox" checked={sleeps} onChange={() => setSleeps((now) => !now)} />
              {JOURNEY_SLEEP_LABEL}
            </label>
          </div>
        ) : null}
        <p id="rest-body">{restIntro(kind, interrupted, nights)}</p>
        {loaded === null ? <p role="status">{REST_LOADING}</p> : null}
        {loaded !== null && 'error' in loaded ? (
          <p class="form-error" role="alert">
            {loaded.error}
          </p>
        ) : null}
        {preview === null ? null : (
          <>
            <ul class="rest-members">
              {preview.members.map((member) => {
                const id = `rest-${member.characterId}`;
                const can = full ? selectable(member) : takesPart(member, false);
                const diner =
                  full && !left.has(member.characterId) ? dinerOf(member.characterId) : undefined;
                const asked =
                  full && !left.has(member.characterId) && sleep?.on
                    ? sleep.diners.find(({ characterId }) => characterId === member.characterId)
                    : undefined;
                // What the night asks says what hunger and thirst do as well, so it is the one to read when there is one.
                const askedSave = asked?.save ?? null;
                const doomed = asked ?? diner;
                const fate = doomed === undefined ? null : fateText(doomed.fate);
                const note = diner === undefined ? null : failNote(diner.exhaustion);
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
                      {diner === undefined ? null : (
                        <span class="rest-need">
                          {dinerText(diner, nameOf)}
                          {note === null ? '' : ` (${note})`}
                        </span>
                      )}
                      {askedSave === null ? null : (
                        <span class="rest-need">{sleepDinerText(askedSave)}</span>
                      )}
                      {fate === null ? null : (
                        <span class="rest-fate">{`${member.name} ${fate}.`}</span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
            {journey === null ? null : (
              <section class="rest-journey" aria-labelledby="rest-journey-title">
                <h3 id="rest-journey-title">{KIND_LABELS.journey}</h3>
                <p>{journeyHeadline(journey.days, preview.day)}</p>
                {journeyLines(journey, nameOf).map(({ what, text }) => (
                  <p key={what} class={what === 'stop' ? 'rest-fate' : undefined}>
                    {text}
                  </p>
                ))}
              </section>
            )}
          </>
        )}
        {preview !== null && full && needs !== null ? (
          <section class="rest-needs" aria-labelledby="rest-needs-title">
            <h3 id="rest-needs-title">{NEEDS_TITLE}</h3>
            {needs.mode === 'off' ? (
              <>
                <p>{NEEDS_OFF_TEXT}</p>
                <button
                  type="button"
                  class="button button-quiet"
                  disabled={busy}
                  onClick={() => count('count')}
                >
                  {NEEDS_TURN_ON}
                </button>
              </>
            ) : (
              <>
                <p>{NEEDS_ON_NOTE}</p>
                <label class="rest-kind">
                  <input
                    type="checkbox"
                    checked={foodHere}
                    onChange={() => setFoodHere((now) => !now)}
                  />
                  {FOOD_HERE_LABEL}
                </label>
                <label class="rest-kind">
                  <input
                    type="checkbox"
                    checked={waterNear}
                    onChange={() => setWaterNear((now) => !now)}
                  />
                  {WATER_NEAR_LABEL}
                </label>
                {missing === null ? null : <p class="rest-missing">{missing}</p>}
                <button
                  type="button"
                  class="button button-quiet"
                  aria-expanded={changing}
                  onClick={() => setChanging((now) => !now)}
                >
                  {NEEDS_CHANGE}
                </button>
                {changing
                  ? needs.diners.map((diner) => (
                      <div key={diner.characterId} class="rest-corrector">
                        <Corrector
                          diner={diner}
                          name={nameOf(diner.characterId)}
                          onChange={(change) => correct(diner.characterId, change)}
                        />
                        {corrections[diner.characterId] === undefined ? null : (
                          <button
                            type="button"
                            class="button button-quiet"
                            onClick={() =>
                              setCorrections((now) => {
                                const { [diner.characterId]: _gone, ...others } = now;
                                return others;
                              })
                            }
                          >
                            {NEEDS_RESET}
                          </button>
                        )}
                      </div>
                    ))
                  : null}
                <button
                  type="button"
                  class="button button-quiet"
                  disabled={busy}
                  onClick={() => count('off')}
                >
                  {NEEDS_TURN_OFF}
                </button>
              </>
            )}
          </section>
        ) : null}
        {preview !== null && full && sleep !== null ? (
          <section class="rest-needs" aria-labelledby="rest-sleep-title">
            <h3 id="rest-sleep-title">{SLEEP_TITLE}</h3>
            <p>{sleep.on ? SLEEP_ON_NOTE : SLEEP_OFF_TEXT}</p>
            <button
              type="button"
              class="button button-quiet"
              disabled={busy}
              onClick={() => asking(!sleep.on)}
            >
              {sleep.on ? SLEEP_TURN_OFF : SLEEP_TURN_ON}
            </button>
          </section>
        ) : null}
        {preview !== null && knowsShort(preview) && !journeying ? (
          <label class="rest-interrupted">
            <input
              type="checkbox"
              checked={interrupted}
              onChange={() => setInterruptedOn((now) => !now)}
            />
            {INTERRUPTED_LABEL}
          </label>
        ) : null}
        {deadly ? (
          <label class="rest-kind rest-confirm-death">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={() => setConfirmed((now) => !now)}
            />
            {DEATH_CONFIRM}
          </label>
        ) : null}
        {preview !== null && kind === 'long' && full && rested.length > 0 && blocked === null ? (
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
            disabled={
              busy ||
              preview === null ||
              blocked !== null ||
              rested.length === 0 ||
              (journeying && typedDays === null) ||
              (deadly && safeDays === null && !confirmed)
            }
            onClick={confirm}
          >
            {busy
              ? REST_BUSY
              : preview === null
                ? REST_TITLE
                : finishLabel(kind, interrupted, preview.day, going, stopped)}
          </button>
        </div>
      </div>
    </div>
  );
}
