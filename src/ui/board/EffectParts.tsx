import type {
  AttackPlan,
  Flight,
  Kind,
  Point,
  Timing,
  Told,
} from '../../application/effects/effectPlan';
import type { Verdict } from '../../application/effects/scenes';

const SPARKS = [0, 60, 120, 180, 240, 300] as const;

export const num = (value: number): string => value.toFixed(2);

export const at = ({ x, y }: Point) => ({ '--x': num(x), '--y': num(y) });

/** Where a blow of a weapon is drawn: just short of the end of its way, which for a miss lies beside the target. */
function blowAt({ to, angle }: Flight): Point {
  const radians = (angle * Math.PI) / 180;
  const back = 0.2;
  return { x: to.x - Math.cos(radians) * back, y: to.y - Math.sin(radians) * back };
}

const isBlow = (weapon: AttackPlan['weapon']): boolean =>
  weapon === 'slash' || weapon === 'thrust' || weapon === 'bash';

function Art({ weapon }: { weapon: AttackPlan['weapon'] }) {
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

/** What is written beside a blow: the number, the result in words, and the type of damage in words for whoever does not tell colours. */
function Words({ told, kind }: { told: Told; kind: Kind }) {
  return (
    <span class="fx-label">
      {told.amount === null ? null : <b class="fx-number">−{told.amount}</b>}
      {told.words === null ? null : <b class="fx-words">{told.words}</b>}
      {kind.typeName === null ? null : <b class="fx-type">{kind.typeName}</b>}
    </span>
  );
}

/** The shape that tells a hit from a miss without colour: a burst for a blow that lands, a cross for one that does not. */
function Mark({
  verdict,
  sparks = true,
}: {
  verdict: Verdict | null;
  sparks?: boolean | undefined;
}) {
  if (verdict === 'miss') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" class="fx-cross">
        <path class="fx-outline" d="M5 5l14 14M19 5L5 19" />
        <path class="fx-ink" d="M5 5l14 14M19 5L5 19" />
      </svg>
    );
  }
  if (verdict === null) return null;
  return (
    <>
      <i class="fx-flash" />
      {sparks
        ? SPARKS.map((angle) => <i key={angle} class="fx-spark" style={{ '--a': `${angle}deg` }} />)
        : null}
    </>
  );
}

export function Impact({
  timing,
  told,
  kind,
  target,
  sparks,
}: {
  timing: Timing;
  told: Told;
  kind: Kind;
  target: Point;
  sparks?: boolean | undefined;
}) {
  return (
    <span
      class="fx-impact"
      data-verdict={told.verdict ?? undefined}
      data-type={kind.tint ?? undefined}
      style={{
        ...at(target),
        '--delay': `${timing.impactAt}ms`,
        '--ms': `${timing.impactMs}ms`,
        '--read': `${timing.readMs}ms`,
      }}
    >
      <i class="fx-ring" />
      <Mark verdict={told.verdict} sparks={sparks} />
      <Words told={told} kind={kind} />
    </span>
  );
}

export function Shot({
  weapon,
  flight,
  kind,
}: {
  weapon: AttackPlan['weapon'];
  flight: Flight;
  kind: Kind;
}) {
  const blow = isBlow(weapon);
  const from = blow ? blowAt(flight) : flight.from;
  const to = blow ? blowAt(flight) : flight.to;
  return (
    <span
      class="fx-shot"
      data-weapon={weapon}
      data-type={kind.tint ?? undefined}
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
        <Art weapon={weapon} />
      </span>
    </span>
  );
}

/** The dashed way between the two ends of a blow, and a mark where it starts: the calm version has nothing that travels. */
export function CalmWay({ flight, origin }: { flight: Flight | null; origin: Point | null }) {
  return (
    <>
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
    </>
  );
}

/** Where a blow landed, in the calm version: a mark of a shape that tells hit from miss, and what is written of it. */
export function CalmResult({ place, told, kind }: { place: Point; told: Told; kind: Kind }) {
  return (
    <span
      class="fx-result"
      data-verdict={told.verdict ?? undefined}
      data-type={kind.tint ?? undefined}
      style={at(place)}
    >
      <i class="fx-target" />
      <Mark verdict={told.verdict} />
      <Words told={told} kind={kind} />
    </span>
  );
}
