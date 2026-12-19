import type { Flight, Plan, Point } from '../../application/effects/effectPlan';
import './effects.css';
import { type SceneSource, useCombatScenes } from '../table/useCombatScenes';
import type { BoardFrame } from './BoardStage';

const SPARKS = [0, 60, 120, 180, 240, 300] as const;

const num = (value: number): string => value.toFixed(2);

const at = ({ x, y }: Point) => ({ '--x': num(x), '--y': num(y) });

/** Where a blow of a weapon is drawn: just short of the end of its way, which for a miss lies beside the target. */
function blowAt({ to, angle }: Flight): Point {
  const radians = (angle * Math.PI) / 180;
  const back = 0.2;
  return { x: to.x - Math.cos(radians) * back, y: to.y - Math.sin(radians) * back };
}

const isBlow = ({ weapon }: Plan): boolean =>
  weapon === 'slash' || weapon === 'thrust' || weapon === 'bash';

function Art({ weapon }: { weapon: Plan['weapon'] }) {
  switch (weapon) {
    case 'arrow':
      return (
        <svg aria-hidden="true" viewBox="0 0 48 12" class="fx-art">
          <path class="fx-outline" d="M2 6H41M2 6l5-5M2 6l5 5M8 6l5-5M8 6l5 5" />
          <path class="fx-outline fx-solid" d="M35 1l12 5-12 5z" />
          <path class="fx-ink" d="M2 6H41M2 6l5-5M2 6l5 5M8 6l5-5M8 6l5 5" />
          <path class="fx-ink fx-solid" d="M35 1.5L46 6l-11 4.5z" />
        </svg>
      );
    case 'thrown':
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" class="fx-art">
          <path class="fx-outline fx-solid" d="M3 21L14 10M13 3l8 8-5 3-6-6z" />
          <path class="fx-ink" d="M3 21L14 10" />
          <path class="fx-ink fx-solid" d="M13.5 4.5l6 6-3.5 2.2-4.7-4.7z" />
        </svg>
      );
    case 'bolt':
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" class="fx-art">
          <circle class="fx-outline fx-solid" cx="12" cy="12" r="10" />
          <circle class="fx-ink fx-ring-ink" cx="12" cy="12" r="9" />
          <circle class="fx-glow" cx="12" cy="12" r="7" />
          <circle class="fx-core" cx="12" cy="12" r="3.2" />
        </svg>
      );
    case 'slash':
      return (
        <svg aria-hidden="true" viewBox="0 0 48 48" class="fx-art">
          <path class="fx-outline fx-solid" d="M6 42C10 16 28 4 44 6 30 12 18 24 6 42z" />
          <path class="fx-ink fx-solid" d="M9 38C13 18 28 8 40 7 29 14 19 25 9 38z" />
        </svg>
      );
    case 'thrust':
      return (
        <svg aria-hidden="true" viewBox="0 0 48 12" class="fx-art">
          <path class="fx-outline fx-solid" d="M0 3h32l15 3-15 3H0z" />
          <path class="fx-ink fx-solid" d="M3 4h28l12 2-12 2H3z" />
        </svg>
      );
    case 'bash':
      return (
        <svg aria-hidden="true" viewBox="0 0 48 24" class="fx-art">
          <path class="fx-outline fx-solid" d="M1 9h26v-3l8-3h7l5 4v10l-5 4h-7l-8-3v-3H1z" />
          <path class="fx-ink fx-solid" d="M4 11h25v-3l7-2h5l3 3v6l-3 3h-5l-7-2v-3H4z" />
        </svg>
      );
  }
}

function Words({ plan }: { plan: Plan }) {
  return (
    <span class="fx-label">
      {plan.amount === null ? null : <b class="fx-number">−{plan.amount}</b>}
      {plan.words === null ? null : <b class="fx-words">{plan.words}</b>}
    </span>
  );
}

/** The shape that tells a hit from a miss without colour: a burst for a blow that lands, a cross for one that does not. */
function Mark({ plan }: { plan: Plan }) {
  if (plan.verdict === 'miss') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" class="fx-cross">
        <path class="fx-outline" d="M5 5l14 14M19 5L5 19" />
        <path class="fx-ink" d="M5 5l14 14M19 5L5 19" />
      </svg>
    );
  }
  if (plan.verdict === null) return null;
  return (
    <>
      <i class="fx-flash" />
      {SPARKS.map((angle) => (
        <i key={angle} class="fx-spark" style={{ '--a': `${angle}deg` }} />
      ))}
    </>
  );
}

function Impact({ plan, target }: { plan: Plan; target: Point }) {
  return (
    <span
      class="fx-impact"
      data-verdict={plan.verdict ?? undefined}
      style={{
        ...at(target),
        '--delay': `${plan.impactAt}ms`,
        '--ms': `${plan.impactMs}ms`,
        '--read': `${plan.readMs}ms`,
      }}
    >
      <i class="fx-ring" />
      <Mark plan={plan} />
      <Words plan={plan} />
    </span>
  );
}

function Shot({ plan, flight }: { plan: Plan; flight: Flight }) {
  const blow = isBlow(plan);
  const from = blow ? blowAt(flight) : flight.from;
  const to = blow ? blowAt(flight) : flight.to;
  return (
    <span
      class="fx-shot"
      data-weapon={plan.weapon}
      style={{
        '--x0': num(from.x),
        '--y0': num(from.y),
        '--x1': num(to.x),
        '--y1': num(to.y),
        '--a': `${flight.angle.toFixed(1)}deg`,
        '--ms': `${flight.ms}ms`,
      }}
    >
      <span class="fx-spin">
        <Art weapon={plan.weapon} />
      </span>
    </span>
  );
}

function Full({ plan }: { plan: Plan }) {
  return (
    <div class="fx-scene">
      {plan.flight ? <Shot plan={plan} flight={plan.flight} /> : null}
      {plan.origin !== null && plan.flight === null ? (
        <span class="fx-gesture" style={{ ...at(plan.origin), '--ms': `${plan.impactMs}ms` }} />
      ) : null}
      {plan.target ? <Impact plan={plan} target={plan.target} /> : null}
    </div>
  );
}

function Calm({ plan }: { plan: Plan }) {
  const { flight, origin, target } = plan;
  return (
    <div class="fx-scene fx-calm" style={{ '--ms': `${plan.impactMs}ms` }}>
      {flight ? (
        <span
          class="fx-line"
          style={{
            '--x': num(flight.from.x),
            '--y': num(flight.from.y),
            '--a': `${flight.angle.toFixed(1)}deg`,
            '--len': num(flight.length),
          }}
        />
      ) : null}
      {origin ? <span class="fx-origin" style={at(origin)} /> : null}
      {target ? (
        <span class="fx-result" data-verdict={plan.verdict ?? undefined} style={at(target)}>
          <i class="fx-target" />
          <Mark plan={plan} />
          <Words plan={plan} />
        </span>
      ) : null}
    </div>
  );
}

/**
 * The arrows and blows of the fight, over the board: one plane that sits where the map does and is as
 * big as a cell is, so everything inside is measured in cells and follows the map as it is moved or
 * zoomed. It tells nothing the chat does not say, so it is hidden from a screen reader.
 */
export function EffectLayer({ frame, ...source }: SceneSource & { frame: BoardFrame }) {
  const plays = useCombatScenes(source, frame);
  const { view } = frame;
  return (
    <div class="effect-layer" aria-hidden="true">
      <div
        class="effect-plane"
        style={{
          fontSize: `${view.cellPx}px`,
          transform: `translate(${view.x}px, ${view.y}px)`,
        }}
      >
        {plays.map(({ key, plan }) =>
          plan.calm ? <Calm key={key} plan={plan} /> : <Full key={key} plan={plan} />,
        )}
      </div>
    </div>
  );
}
