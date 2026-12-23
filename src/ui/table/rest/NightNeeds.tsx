import { useState } from 'preact/hooks';
import type {
  NeedsDiner,
  NeedsPreview,
  Share,
  SleepPreview,
} from '../../../application/rest/RestGateway';
import {
  FOOD_HERE_LABEL,
  foodLabel,
  missingText,
  NEEDS_CHANGE,
  NEEDS_OFF_TEXT,
  NEEDS_ON_NOTE,
  NEEDS_RESET,
  NEEDS_TITLE,
  NEEDS_TURN_OFF,
  NEEDS_TURN_ON,
  SHARE_LABELS,
  SLEEP_OFF_TEXT,
  SLEEP_ON_NOTE,
  SLEEP_TITLE,
  SLEEP_TURN_OFF,
  SLEEP_TURN_ON,
  WATER_NEAR_LABEL,
  waterLabel,
} from '../../../application/rest/restTexts';
import { Tick } from './Tick';
import type { RestDesk } from './useRest';

type NameOf = (characterId: string) => string;

const SHARES = Object.keys(SHARE_LABELS) as Share[];

/** What the game master may say somebody really ate or drank. */
function Corrector({ desk, diner, name }: { desk: RestDesk; diner: NeedsDiner; name: string }) {
  const { characterId } = diner;
  return (
    <div class="rest-corrector">
      <div class="rest-correct">
        {(['food', 'water'] as const).map((what) => (
          <label key={what}>
            {what === 'food' ? foodLabel(name) : waterLabel(name)}
            <select
              value={diner[what]}
              onChange={(event) =>
                desk.correct(characterId, { [what]: event.currentTarget.value as Share })
              }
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
      {desk.form.conditions.corrections[characterId] === undefined ? null : (
        <button
          type="button"
          class="button button-quiet"
          onClick={() => desk.correct(characterId, null)}
        >
          {NEEDS_RESET}
        </button>
      )}
    </div>
  );
}

function CountedNeeds({
  desk,
  needs,
  nameOf,
}: {
  desk: RestDesk;
  needs: Extract<NeedsPreview, { mode: 'count' }>;
  nameOf: NameOf;
}) {
  const [changing, setChanging] = useState(false);
  const { foodHere, waterNear } = desk.form.conditions;
  const missing = missingText(needs.missing);
  return (
    <>
      <p>{NEEDS_ON_NOTE}</p>
      <Tick
        label={FOOD_HERE_LABEL}
        checked={foodHere}
        onChange={(on) => desk.changeDay({ foodHere: on })}
      />
      <Tick
        label={WATER_NEAR_LABEL}
        checked={waterNear}
        onChange={(on) => desk.changeDay({ waterNear: on })}
      />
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
            <Corrector
              key={diner.characterId}
              desk={desk}
              diner={diner}
              name={nameOf(diner.characterId)}
            />
          ))
        : null}
      <button
        type="button"
        class="button button-quiet"
        disabled={desk.busy}
        onClick={() => desk.countNeeds(false)}
      >
        {NEEDS_TURN_OFF}
      </button>
    </>
  );
}

/** The food and the water of the day, for a table that counts them or may start to. */
export function FoodAndWater({
  desk,
  needs,
  nameOf,
}: {
  desk: RestDesk;
  needs: NeedsPreview;
  nameOf: NameOf;
}) {
  return (
    <section class="rest-needs" aria-labelledby="rest-needs-title">
      <h3 id="rest-needs-title">{NEEDS_TITLE}</h3>
      {needs.mode === 'count' ? (
        <CountedNeeds desk={desk} needs={needs} nameOf={nameOf} />
      ) : (
        <>
          <p>{NEEDS_OFF_TEXT}</p>
          <button
            type="button"
            class="button button-quiet"
            disabled={desk.busy}
            onClick={() => desk.countNeeds(true)}
          >
            {NEEDS_TURN_ON}
          </button>
        </>
      )}
    </section>
  );
}

/** Whether the table asks a save for the nights without a long rest. */
export function SleepSaves({ desk, sleep }: { desk: RestDesk; sleep: SleepPreview }) {
  return (
    <section class="rest-needs" aria-labelledby="rest-sleep-title">
      <h3 id="rest-sleep-title">{SLEEP_TITLE}</h3>
      <p>{sleep.on ? SLEEP_ON_NOTE : SLEEP_OFF_TEXT}</p>
      <button
        type="button"
        class="button button-quiet"
        disabled={desk.busy}
        onClick={() => desk.askSleepSaves(!sleep.on)}
      >
        {sleep.on ? SLEEP_TURN_OFF : SLEEP_TURN_ON}
      </button>
    </section>
  );
}
