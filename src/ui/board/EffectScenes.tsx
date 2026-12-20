import type {
  AreaPlan,
  FallPlan,
  HealPlan,
  ShieldPlan,
  Timing,
} from '../../application/effects/effectPlan';
import { at, CalmResult, CalmWay, Impact, num, Shot } from './EffectParts';

const CROSSES = [-0.35, -0.12, 0.12, 0.35, 0] as const;

const timed = (timing: Timing) => ({
  '--delay': `${timing.impactAt}ms`,
  '--ms': `${timing.impactMs}ms`,
  '--read': `${timing.readMs}ms`,
});

/** The type of damage of an area in words, clear of the numbers of the creatures hit, for whoever does not tell colours. */
function TypeName({ plan }: { plan: AreaPlan }) {
  const { typeName, tag } = plan;
  return typeName === null ? null : (
    <span
      class="fx-tag"
      data-above={tag.above ? '' : undefined}
      style={{
        ...at(tag.at),
        ...timed(plan),
        '--w': tag.within,
        '--n': typeName.length,
      }}
    >
      <span class="fx-label">
        <b class="fx-type">{typeName}</b>
      </span>
    </span>
  );
}

/** The ground the area covers: its cells, as one shape, or a disc when only the creatures are known. */
function Blast({ plan }: { plan: AreaPlan }) {
  const { blast } = plan;
  if (blast.kind === 'disc') {
    return (
      <span
        class="fx-blast"
        style={{ ...at(blast.centre), ...timed(plan), '--r': num(blast.radius) }}
      >
        <i class="fx-disc" />
      </span>
    );
  }
  const left = Math.min(...blast.cells.map(({ x }) => x));
  const top = Math.min(...blast.cells.map(({ y }) => y));
  const width = Math.max(...blast.cells.map(({ x }) => x)) + 1 - left;
  const height = Math.max(...blast.cells.map(({ y }) => y)) + 1 - top;
  return (
    <svg
      aria-hidden="true"
      class="fx-ground"
      viewBox={`${left} ${top} ${width} ${height}`}
      style={{
        ...at({ x: left, y: top }),
        ...timed(plan),
        '--cols': width,
        '--rows': height,
      }}
    >
      <path d={blast.cells.map(({ x, y }) => `M${x} ${y}h1v1h-1z`).join('')} />
    </svg>
  );
}

/** A shot to the middle of the creatures in view, a blast there, and a blow on each of them at once. */
export function AreaFull({ plan }: { plan: AreaPlan }) {
  const kind = { tint: plan.tint, typeName: null };
  return (
    <div class="fx-scene" data-type={plan.tint ?? undefined}>
      {plan.flight ? <Shot weapon="bolt" flight={plan.flight} kind={plan} /> : null}
      {plan.origin !== null && plan.flight === null ? (
        <span class="fx-gesture" style={{ ...at(plan.origin), '--ms': `${plan.impactMs}ms` }} />
      ) : null}
      <Blast plan={plan} />
      <TypeName plan={plan} />
      {plan.landings.map((landing) => (
        <Impact
          key={`${landing.at.x},${landing.at.y}`}
          timing={plan}
          told={landing}
          kind={kind}
          target={landing.at}
          sparks={false}
        />
      ))}
    </div>
  );
}

/** The same, still: the blast is tinted and does not grow, and each creature has its mark and its number. */
export function AreaCalm({ plan }: { plan: AreaPlan }) {
  const kind = { tint: plan.tint, typeName: null };
  return (
    <div
      class="fx-scene fx-calm"
      data-type={plan.tint ?? undefined}
      style={{ '--ms': `${plan.impactMs}ms` }}
    >
      <CalmWay flight={plan.flight} origin={plan.origin} />
      <Blast plan={plan} />
      <TypeName plan={plan} />
      {plan.landings.map((landing) => (
        <CalmResult
          key={`${landing.at.x},${landing.at.y}`}
          place={landing.at}
          told={landing}
          kind={kind}
        />
      ))}
    </div>
  );
}

/** Crosses that rise from the creature, and what it gained. */
export function Heal({ plan }: { plan: HealPlan }) {
  const crosses = plan.calm ? [0] : CROSSES;
  return (
    <div
      class={plan.calm ? 'fx-scene fx-calm' : 'fx-scene'}
      style={{ '--ms': `${plan.impactMs}ms` }}
    >
      <span class="fx-mend" style={{ ...at(plan.at), ...timed(plan) }}>
        {crosses.map((shift) => (
          <i key={shift} class="fx-plus" style={{ '--dx': shift }} />
        ))}
        {plan.amount === null ? null : (
          <span class="fx-label">
            <b class="fx-number">+{plan.amount}</b>
          </span>
        )}
      </span>
    </div>
  );
}

/** A shield on the creature that passed its saving throw, with the word. */
export function Shield({ plan }: { plan: ShieldPlan }) {
  return (
    <div
      class={plan.calm ? 'fx-scene fx-calm' : 'fx-scene'}
      style={{ '--ms': `${plan.impactMs}ms` }}
    >
      <span class="fx-guard" style={{ ...at(plan.at), ...timed(plan) }}>
        <svg aria-hidden="true" viewBox="0 0 24 28" class="fx-shield">
          <path class="fx-outline fx-solid" d="M12 2l9 3v9c0 6-4 10-9 12-5-2-9-6-9-12V5z" />
          <path class="fx-ink" d="M12 4l7 2.3V14c0 4.800-3 8-7 9.800-4-1.800-7-5-7-9.800V6.300z" />
          <path class="fx-ink" d="M8 13l3 3 5-6" />
        </svg>
        <span class="fx-label">
          <b class="fx-words">{plan.words}</b>
        </span>
      </span>
    </div>
  );
}

/** A dark disc that settles on the creature that fell, and a ring that closes on it. */
export function Fall({ plan }: { plan: FallPlan }) {
  return (
    <div
      class={plan.calm ? 'fx-scene fx-calm' : 'fx-scene'}
      style={{ '--ms': `${plan.impactMs}ms` }}
    >
      <span class="fx-fall" style={{ ...at(plan.at), ...timed(plan), '--size': plan.size }}>
        <i class="fx-dark" />
        <i class="fx-closing" />
      </span>
    </div>
  );
}
