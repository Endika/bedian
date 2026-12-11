import { DEFAULT_PURPOSE_LABEL } from '../../application/dice/quickRolls';
import type { RollMessage } from '../../application/dice/RollMessage';
import { FAILURE_LABEL, HIT_LABELS, SUCCESS_LABEL } from '../../application/dice/verdicts';

type RollLogProps = {
  /** Newest first. */
  rolls: readonly RollMessage[];
  whoOf(roll: RollMessage): string;
};

function RollCard({ roll, who }: { roll: RollMessage; who: string }) {
  return (
    <li class="roll-card" data-hit={roll.hit ?? undefined}>
      <p class="roll-card-head">
        <strong>{who}</strong>
        <span>{roll.purpose === '' ? DEFAULT_PURPOSE_LABEL : roll.purpose}</span>
      </p>
      <p class="roll-card-spec">
        <code>{roll.spec}</code>
      </p>
      <ul class="roll-card-dice" aria-label="Dados">
        {roll.dice.map((die, index) => (
          <li key={`${die.term}:${index}`}>
            {die.discarded ? (
              <s>
                {die.value}
                <span class="dice-sr"> (descartado)</span>
              </s>
            ) : (
              <span>{die.value}</span>
            )}
            <small>d{die.sides}</small>
          </li>
        ))}
      </ul>
      <p class="roll-card-total">
        <span class="dice-sr">Total: </span>
        {roll.total}
      </p>
      <p class="roll-card-verdicts">
        {roll.success === null ? null : (
          <span class="roll-badge" data-ok={roll.success ? 'true' : 'false'}>
            {roll.success ? SUCCESS_LABEL : FAILURE_LABEL}
          </span>
        )}
        {roll.hit === null ? null : (
          <span class="roll-badge" data-hit={roll.hit}>
            {HIT_LABELS[roll.hit]}
          </span>
        )}
      </p>
    </li>
  );
}

/** The record of the rolls, and what the screen reader announces: the die on the stage is only decoration. */
export function RollLog({ rolls, whoOf }: RollLogProps) {
  return (
    <section class="section roll-log" aria-labelledby="roll-log-title">
      <h2 id="roll-log-title">Registro de la mesa</h2>
      <div role="log" aria-live="polite" aria-relevant="additions" aria-label="Tiradas">
        <ol>
          {rolls.map((roll) => (
            <RollCard key={roll.id} roll={roll} who={whoOf(roll)} />
          ))}
        </ol>
      </div>
      {rolls.length === 0 ? (
        <p class="roll-log-empty">Aún no ha rodado ningún dado en esta sesión.</p>
      ) : null}
    </section>
  );
}
