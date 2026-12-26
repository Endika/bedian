import { useRef, useState } from 'preact/hooks';
import { dayLabel, REST_TITLE } from '../../application/rest/restTexts';
import { RestDialog } from './rest/RestDialog';
import { useDay } from './useDay';

/** Renders nothing until the day is read. */
export function DayControl({
  campaignId,
  isGm,
  actions = true,
}: {
  campaignId: string;
  isGm: boolean;
  /** The dialog it opened stays either way. */
  actions?: boolean;
}) {
  const { day, look } = useDay(campaignId);
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (day === null) return null;
  return (
    <div class="day-control">
      <p class="day-label">{dayLabel(day)}</p>
      {isGm && actions ? (
        <button
          ref={button}
          type="button"
          class="button button-quiet"
          aria-haspopup="dialog"
          onClick={() => setAsking(true)}
        >
          {REST_TITLE}
        </button>
      ) : null}
      {asking ? (
        <RestDialog
          campaignId={campaignId}
          onCancel={() => setAsking(false)}
          onRested={() => {
            setAsking(false);
            look();
          }}
        />
      ) : null}
    </div>
  );
}
