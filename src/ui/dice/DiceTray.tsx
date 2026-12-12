import { useEffect, useRef, useState } from 'preact/hooks';
import { diceErrorMessage } from '../../application/dice/messages';
import {
  ADVANTAGE,
  DISADVANTAGE,
  PURPOSE_MAX_LENGTH,
  QUICK_DICE,
  type QuickRoll,
} from '../../application/dice/quickRolls';
import type { RollMessage, RollVisibility } from '../../application/dice/RollMessage';
import { Field } from '../auth/Field';
import { focusField } from '../auth/focusField';
import { useServices } from '../services/ServicesProvider';

type DiceTrayProps = {
  campaignId: string;
  /** Whether this person is a gm and so may roll for the gm. */
  isGm: boolean;
  /** Something else is going on at the table (a die in the air): no new roll yet. */
  disabled: boolean;
  /** A request is leaving: the die shakes in the hand. */
  onStart(spec: string): void;
  onResult(roll: RollMessage): void;
  onFail(): void;
  newKey?: () => string;
};

type Held = { spec: string; purpose: string; visibility: RollVisibility; key: string };

const CHOICES: readonly { value: RollVisibility; label: string; gmOnly: boolean }[] = [
  { value: 'public', label: 'Pública', gmOnly: false },
  { value: 'self', label: 'Solo para mí', gmOnly: false },
  { value: 'gm', label: 'Para el máster', gmOnly: true },
];

export function DiceTray({
  campaignId,
  isGm,
  disabled,
  onStart,
  onResult,
  onFail,
  newKey = () => crypto.randomUUID(),
}: DiceTrayProps) {
  const { dice } = useServices();
  const [spec, setSpec] = useState('');
  const [purpose, setPurpose] = useState('');
  const [visibility, setVisibility] = useState<RollVisibility>('public');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const held = useRef<Held | null>(null);
  const mounted = useRef(true);
  const locked = busy || disabled;

  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  const roll = async (notation: string) => {
    if (locked) return;
    const wanted = notation.trim();
    if (wanted === '') {
      setError(diceErrorMessage('invalid_spec'));
      focusField('dice-spec');
      return;
    }
    const reason = purpose.trim();
    const before = held.current;
    const key =
      before &&
      before.spec === wanted &&
      before.purpose === reason &&
      before.visibility === visibility
        ? before.key
        : newKey();
    held.current = { spec: wanted, purpose: reason, visibility, key };
    setError(null);
    setBusy(true);
    onStart(wanted);
    try {
      const result = await dice.roll({
        campaignId,
        spec: wanted,
        purpose: reason,
        requestKey: key,
        visibility,
      });
      if (result.ok) {
        held.current = null;
        onResult(result.value);
      } else {
        setError(diceErrorMessage(result.error));
        onFail();
      }
    } catch {
      setError(diceErrorMessage('unknown'));
      onFail();
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const quick = ({ label, spec: notation, name }: QuickRoll) => (
    <button
      key={label}
      class="button button-quiet dice-quick"
      type="button"
      aria-label={name}
      aria-disabled={locked ? 'true' : undefined}
      onClick={() => roll(notation)}
    >
      {label}
    </button>
  );

  return (
    <section class="section dice-tray" aria-labelledby="dice-tray-title">
      <h2 id="dice-tray-title">Bandeja de dados</h2>
      <fieldset class="dice-quick-row">
        <legend>Dados rápidos</legend>
        {QUICK_DICE.map(quick)}
      </fieldset>
      <fieldset class="dice-quick-row">
        <legend>Ventaja y desventaja</legend>
        {quick(ADVANTAGE)}
        {quick(DISADVANTAGE)}
      </fieldset>
      <form
        class="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          roll(spec);
        }}
      >
        <Field
          id="dice-spec"
          label="Notación"
          type="text"
          value={spec}
          autocomplete="off"
          error={undefined}
          maxLength={64}
          onInput={setSpec}
        />
        <p class="form-note">Por ejemplo: 2d20kh1+5&gt;=15, 1d8+3 o 1d6[6-5-4(3)].</p>
        <Field
          id="dice-purpose"
          label="¿Para qué es?"
          type="text"
          value={purpose}
          autocomplete="off"
          error={undefined}
          maxLength={PURPOSE_MAX_LENGTH}
          onInput={setPurpose}
        />
        <fieldset class="dice-visibility">
          <legend>¿Quién ve el resultado?</legend>
          {CHOICES.filter((choice) => isGm || !choice.gmOnly).map((choice) => (
            <label key={choice.value}>
              <input
                type="radio"
                name="dice-visibility"
                value={choice.value}
                checked={visibility === choice.value}
                onChange={() => setVisibility(choice.value)}
              />{' '}
              {choice.label}
            </label>
          ))}
        </fieldset>
        <p class="dice-status" role="status">
          {busy ? 'Tirando…' : ''}
        </p>
        <div role="alert">{error ? <p class="form-error">{error}</p> : null}</div>
        <button class="button" type="submit" aria-disabled={locked ? 'true' : undefined}>
          Tirar
        </button>
      </form>
    </section>
  );
}
