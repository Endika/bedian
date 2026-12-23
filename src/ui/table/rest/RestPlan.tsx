import {
  JOURNEY_DAYS_LABEL,
  JOURNEY_SLEEP_LABEL,
  KIND_LABELS,
  type Plan,
} from '../../../application/rest/restTexts';
import { MAX_JOURNEY_DAYS } from '../../../domain/mechanics/RestPolicy';
import { Tick } from './Tick';
import type { RestDesk } from './useRest';

const PLANS: readonly Plan[] = ['long', 'short', 'journey'];

/** The kind of rest, and for a journey the days and whether the group sleeps. */
export function RestPlan({ desk: { form, asked, change } }: { desk: RestDesk }) {
  return (
    <>
      <fieldset class="rest-kinds">
        <legend class="visually-hidden">Tipo de descanso</legend>
        {PLANS.map((plan) => (
          <label key={plan} class="rest-kind">
            <input
              type="radio"
              name="rest-kind"
              checked={form.plan === plan}
              onChange={() => change({ plan })}
            />
            {KIND_LABELS[plan]}
          </label>
        ))}
      </fieldset>
      {asked.journeying ? (
        <div class="rest-journey-setup">
          <label class="rest-days">
            {JOURNEY_DAYS_LABEL}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_JOURNEY_DAYS}
              value={form.daysText}
              aria-invalid={asked.badDays}
              onInput={(event) => change({ daysText: event.currentTarget.value })}
            />
          </label>
          <Tick
            label={JOURNEY_SLEEP_LABEL}
            checked={form.sleeps}
            onChange={(sleeps) => change({ sleeps })}
          />
        </div>
      ) : null}
    </>
  );
}
