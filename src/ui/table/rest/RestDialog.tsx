import { useRef } from 'preact/hooks';
import type { RestPreview } from '../../../application/rest/RestGateway';
import { knowsShort, type RestOutlook } from '../../../application/rest/restForm';
import {
  DEATH_CONFIRM,
  dayLabel,
  finishLabel,
  INTERRUPTED_LABEL,
  journeyHeadline,
  journeyLines,
  KIND_LABELS,
  REST_BUSY,
  REST_CANCEL,
  REST_LOADING,
  REST_TITLE,
  restIntro,
  SPELLS_NOTE,
} from '../../../application/rest/restTexts';
import { useModal } from '../../layout/useModal';
import { FoodAndWater, SleepSaves } from './NightNeeds';
import { nameIn, RestMembers } from './RestMembers';
import { RestPlan } from './RestPlan';
import { Tick } from './Tick';
import { type RestDesk, useRest } from './useRest';

type Props = {
  campaignId: string;
  /** Called with the day that begins once the rest is made. */
  onRested: () => void;
  onCancel: () => void;
};

const Problem = ({ text }: { text: string | null }) =>
  text === null ? null : (
    <p class="form-error" role="alert">
      {text}
    </p>
  );

function Journey({ preview, journey }: { preview: RestPreview; journey: RestOutlook['journey'] }) {
  return journey === null ? null : (
    <section class="rest-journey" aria-labelledby="rest-journey-title">
      <h3 id="rest-journey-title">{KIND_LABELS.journey}</h3>
      <p>{journeyHeadline(journey.days, preview.day)}</p>
      {journeyLines(journey, nameIn(preview)).map(({ what, text }) => (
        <p key={what} class={what === 'stop' ? 'rest-fate' : undefined}>
          {text}
        </p>
      ))}
    </section>
  );
}

/** What the rest asked for comes to, once the server has said it. */
function RestBody({ desk, read }: { desk: RestDesk; read: NonNullable<RestDesk['read']> }) {
  const { preview, outlook } = read;
  const { form, asked, change } = desk;
  const { needs, sleep } = preview;
  return (
    <>
      <RestMembers desk={desk} preview={preview} />
      <Journey preview={preview} journey={outlook.journey} />
      {asked.full && needs !== null ? (
        <FoodAndWater desk={desk} needs={needs} nameOf={nameIn(preview)} />
      ) : null}
      {asked.full && sleep !== null ? <SleepSaves desk={desk} sleep={sleep} /> : null}
      {knowsShort(preview) && !asked.journeying ? (
        <Tick
          label={INTERRUPTED_LABEL}
          checked={asked.interrupted}
          onChange={(interruptedOn) => change({ interruptedOn })}
        />
      ) : null}
      {outlook.risk === '' ? null : (
        <Tick
          danger
          label={DEATH_CONFIRM}
          checked={form.confirmed}
          onChange={(confirmed) => change({ confirmed })}
        />
      )}
      {asked.kind === 'long' &&
      asked.full &&
      outlook.rested.length > 0 &&
      outlook.blocked === null ? (
        <p class="rest-note">{SPELLS_NOTE}</p>
      ) : null}
      <Problem text={outlook.blocked} />
    </>
  );
}

/** What the rest does for whom, with the way to leave someone out, the kind of rest, and the button that makes it. */
export function RestDialog({ campaignId, onRested, onCancel }: Props) {
  const desk = useRest(campaignId, onRested);
  const cancel = useRef<HTMLButtonElement>(null);
  const { box, onKeyDown } = useModal(cancel, onCancel);
  const { asked, read, busy } = desk;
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
          {read === null ? '' : `: ${dayLabel(read.preview.day)}`}
        </h2>
        {read !== null && knowsShort(read.preview) ? <RestPlan desk={desk} /> : null}
        <p id="rest-body">{restIntro(asked.kind, asked.interrupted, asked.days)}</p>
        {read === null && desk.unread === null ? <p role="status">{REST_LOADING}</p> : null}
        <Problem text={desk.unread} />
        {read === null ? null : <RestBody desk={desk} read={read} />}
        <Problem text={desk.error} />
        <div class="dialog-actions">
          <button type="button" class="button button-quiet" ref={cancel} onClick={onCancel}>
            {REST_CANCEL}
          </button>
          <button
            type="button"
            class="button"
            disabled={busy || !read?.outlook.ready}
            onClick={desk.make}
          >
            {busy
              ? REST_BUSY
              : read === null
                ? REST_TITLE
                : finishLabel(
                    asked.kind,
                    asked.interrupted,
                    read.preview.day,
                    read.outlook.going,
                    read.outlook.stopped,
                  )}
          </button>
        </div>
      </div>
    </div>
  );
}
