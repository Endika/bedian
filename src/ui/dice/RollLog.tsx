import { DEFAULT_PURPOSE_LABEL } from '../../application/dice/quickRolls';
import type { RollMessage, RollResult, RollSecret } from '../../application/dice/RollMessage';
import { FAILURE_LABEL, HIT_LABELS, SUCCESS_LABEL } from '../../application/dice/verdicts';
import { Icon } from '../layout/icons';
import { CommitmentBadge } from './CommitmentBadge';

type RollLogProps = {
  /** Newest first. */
  rolls: readonly RollMessage[];
  whoOf(roll: RollMessage): string;
  /** The secrets this person may read, by roll id. */
  secrets?: Readonly<Record<string, RollSecret>>;
  /** Whether this person is a gm of the table and so may reveal gm rolls. */
  isGm?: boolean;
  onReveal?(roll: RollMessage): void;
};

type CardProps = {
  roll: RollMessage;
  who: string;
  secret: RollSecret | undefined;
  canReveal: boolean;
  onReveal(): void;
};

function Result({ result }: { result: RollResult }) {
  return (
    <>
      <ul class="roll-card-dice" aria-label="Dados">
        {result.dice.map((die, index) => (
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
        {result.total}
      </p>
      <p class="roll-card-verdicts">
        {result.success === null ? null : (
          <span class="roll-badge" data-ok={result.success ? 'true' : 'false'}>
            {result.success ? SUCCESS_LABEL : FAILURE_LABEL}
          </span>
        )}
        {result.hit === null ? null : (
          <span class="roll-badge" data-hit={result.hit}>
            {HIT_LABELS[result.hit]}
          </span>
        )}
      </p>
    </>
  );
}

function RollCard({ roll, who, secret, canReveal, onReveal }: CardProps) {
  const hidden = roll.visibility !== 'public';
  // What this person can see: the public result, or else the secret they are allowed to read.
  const result = roll.result ?? secret?.result ?? null;
  const salt = roll.salt ?? secret?.salt ?? null;
  const secretOnly = roll.result === null && result !== null;
  return (
    <li
      class="roll-card"
      data-source={roll.source === 'physical' ? 'physical' : undefined}
      data-hit={result?.hit ?? undefined}
      data-sealed={result ? undefined : ''}
    >
      <p class="roll-card-head">
        <strong>{who}</strong>
        <span>{roll.purpose === '' ? DEFAULT_PURPOSE_LABEL : roll.purpose}</span>
      </p>
      <p class="roll-card-spec">
        <code>{roll.spec}</code>
      </p>
      {roll.source === 'physical' ? (
        <p class="roll-card-verdicts">
          <span class="roll-badge roll-physical">
            <Icon name="hand" size={16} /> dado físico
          </span>
        </p>
      ) : null}
      {result ? <Result result={result} /> : <p class="roll-card-sealed">Tirada oculta</p>}
      {hidden ? (
        <p class="roll-card-verdicts">
          {secretOnly ? <span class="roll-badge">Oculta</span> : null}
          <CommitmentBadge roll={roll} result={result} salt={salt} />
        </p>
      ) : null}
      {canReveal ? (
        <button class="button button-quiet" type="button" onClick={onReveal}>
          Revelar
          <span class="dice-sr"> la tirada oculta</span>
        </button>
      ) : null}
    </li>
  );
}

/**
 * The record of the rolls, and what the screen reader announces: the die on the stage is only
 * decoration. A sealed roll announces only that it is hidden; its value reaches nobody who may not read it.
 */
export function RollLog({ rolls, whoOf, secrets = {}, isGm = false, onReveal }: RollLogProps) {
  return (
    <section class="section roll-log" aria-labelledby="roll-log-title">
      <h2 id="roll-log-title">Registro de la mesa</h2>
      <div role="log" aria-live="polite" aria-relevant="additions" aria-label="Tiradas">
        <ol>
          {rolls.map((roll) => (
            <RollCard
              key={roll.id}
              roll={roll}
              who={whoOf(roll)}
              secret={secrets[roll.id]}
              canReveal={isGm && roll.visibility === 'gm' && roll.result === null}
              onReveal={() => onReveal?.(roll)}
            />
          ))}
        </ol>
      </div>
      {rolls.length === 0 ? (
        <p class="roll-log-empty">Aún no ha rodado ningún dado en esta sesión.</p>
      ) : null}
    </section>
  );
}
