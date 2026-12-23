import type { AttackPlan, Plan } from '../../application/effects/effectPlan';
import './effects.css';
import { type SceneSource, useCombatScenes } from '../table/useCombatScenes';
import type { BoardFrame } from './boardFrame';
import { at, CalmResult, CalmWay, Impact, Shot } from './EffectParts';
import { AreaCalm, AreaFull, Fall, Heal, Shield } from './EffectScenes';

function Full({ plan }: { plan: AttackPlan }) {
  return (
    <div class="fx-scene" data-type={plan.tint ?? undefined}>
      {plan.flight ? <Shot weapon={plan.weapon} flight={plan.flight} kind={plan} /> : null}
      {plan.origin !== null && plan.flight === null ? (
        <span class="fx-gesture" style={{ ...at(plan.origin), '--ms': `${plan.impactMs}ms` }} />
      ) : null}
      {plan.target ? <Impact timing={plan} told={plan} kind={plan} target={plan.target} /> : null}
    </div>
  );
}

function Calm({ plan }: { plan: AttackPlan }) {
  return (
    <div class="fx-scene fx-calm" style={{ '--ms': `${plan.impactMs}ms` }}>
      <CalmWay flight={plan.flight} origin={plan.origin} />
      {plan.target ? <CalmResult place={plan.target} told={plan} kind={plan} /> : null}
    </div>
  );
}

function Scene({ plan }: { plan: Plan }) {
  switch (plan.kind) {
    case 'attack':
      return plan.calm ? <Calm plan={plan} /> : <Full plan={plan} />;
    case 'area':
      return plan.calm ? <AreaCalm plan={plan} /> : <AreaFull plan={plan} />;
    case 'heal':
      return <Heal plan={plan} />;
    case 'shield':
      return <Shield plan={plan} />;
    case 'fall':
      return <Fall plan={plan} />;
  }
}

/**
 * The fight of the table, over the board: one plane that sits where the map does and is as big as a cell
 * is, so everything inside is measured in cells and follows the map as it is moved or zoomed. It tells
 * nothing the chat does not say, so it is hidden from a screen reader.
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
        {plays.map(({ key, plan }) => (
          <Scene key={key} plan={plan} />
        ))}
      </div>
    </div>
  );
}
