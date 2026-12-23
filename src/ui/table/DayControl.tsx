import { useRef, useState } from 'preact/hooks';
import { dayLabel, REST_TITLE } from '../../application/rest/restTexts';
import { RestDialog } from './rest/RestDialog';
import { useDay } from './useDay';

/**
 * The day of the game, for everyone at the table; and for the game master the way to end it with a long
 * rest. It says nothing until the day is read, so a server that does not have days shows nothing.
 */
export function DayControl({
  campaignId,
  isGm,
  actions = true,
}: {
  campaignId: string;
  isGm: boolean;
  /** Whether its button shows; the dialog it opened stays either way. */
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
