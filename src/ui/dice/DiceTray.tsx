import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { diceErrorMessage } from '../../application/dice/messages';
import { checkFaces, faceSlots } from '../../application/dice/physicalFaces';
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
import { faceInputId, PhysicalFaces } from './PhysicalFaces';

type DiceTrayProps = {
  campaignId: string;
  /** Whether this person is a gm and so may roll for the gm. */
  isGm: boolean;
  /** Whether the table lets its members write down what real dice showed. */
  allowPhysical: boolean;
  /** Something else is going on at the table (a die in the air): no new roll yet. */
  disabled: boolean;
  /** A request is leaving: the die shakes in the hand. */
  onStart(spec: string): void;
  onResult(roll: RollMessage): void;
  onFail(): void;
  /** Settings of the table that go with the dice, shown among the options. */
  children?: ComponentChildren;
  newKey?: () => string;
};

type Held = {
  spec: string;
  purpose: string;
  visibility: RollVisibility;
  faces: string;
  key: string;
};

const CHOICES: readonly { value: RollVisibility; label: string; gmOnly: boolean }[] = [
  { value: 'public', label: 'Pública', gmOnly: false },
  { value: 'self', label: 'Solo para mí', gmOnly: false },
  { value: 'gm', label: 'Para el máster', gmOnly: true },
];

export function DiceTray({
  campaignId,
  isGm,
  allowPhysical,
  disabled,
  onStart,
  onResult,
  onFail,
  children,
  newKey = () => crypto.randomUUID(),
}: DiceTrayProps) {
  const { dice } = useServices();
  const [spec, setSpec] = useState('');
  const [purpose, setPurpose] = useState('');
  const [visibility, setVisibility] = useState<RollVisibility>('public');
  const [physical, setPhysical] = useState(false);
  const [typed, setTyped] = useState<readonly string[]>([]);
  const [problems, setProblems] = useState<readonly (string | null)[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const held = useRef<Held | null>(null);
  const mounted = useRef(true);
  const locked = busy || disabled;
  // The switch can disappear while it is on, when the gm turns the option off.
  const byHand = allowPhysical && physical;
  const slots = byHand ? faceSlots(spec) : null;

  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  const roll = async (notation: string) => {
    if (locked) return;
    const wanted = notation.trim();
    const faces = byHand ? checkFaces(slots ?? [], typed) : null;
    if (wanted === '' || (byHand && slots === null)) {
      setError(diceErrorMessage('invalid_spec'));
      focusField('dice-spec');
      return;
    }
    if (faces && faces.faces === null) {
      setError(null);
      setProblems(faces.problems);
      focusField(faceInputId(faces.problems.findIndex((problem) => problem !== null)));
      return;
    }
    const reason = purpose.trim();
    const visible: RollVisibility = byHand ? 'public' : visibility;
    const proof = JSON.stringify(faces?.faces ?? null);
    const before = held.current;
    const key =
      before &&
      before.spec === wanted &&
      before.purpose === reason &&
      before.visibility === visible &&
      before.faces === proof
        ? before.key
        : newKey();
    held.current = { spec: wanted, purpose: reason, visibility: visible, faces: proof, key };
    setError(null);
    setProblems([]);
    setBusy(true);
    // Real dice have nothing to shake while the server answers.
    if (!byHand) onStart(wanted);
    try {
      const result = await dice.roll({
        campaignId,
        spec: wanted,
        purpose: reason,
        requestKey: key,
        visibility: visible,
        ...(faces?.faces ? { faces: faces.faces } : {}),
      });
      if (result.ok) {
        held.current = null;
        if (byHand) setTyped([]);
        onResult(result.value);
      } else {
        setError(diceErrorMessage(result.error));
        if (!byHand) onFail();
      }
    } catch {
      setError(diceErrorMessage('unknown'));
      if (!byHand) onFail();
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
      onClick={() => (byHand ? setSpec(notation) : roll(notation))}
    >
      {label}
    </button>
  );

  return (
    <section class="dice-tray" aria-labelledby="dice-tray-title">
      <h2 id="dice-tray-title" class="visually-hidden">
        Bandeja de dados
      </h2>
      <div class="dice-quick-rows">
        <fieldset class="dice-quick-row">
          <legend class="dice-sr">Dados rápidos</legend>
          {QUICK_DICE.map(quick)}
        </fieldset>
        <fieldset class="dice-quick-row">
          <legend class="dice-sr">Ventaja y desventaja</legend>
          {quick(ADVANTAGE)}
          {quick(DISADVANTAGE)}
        </fieldset>
      </div>
      <form
        class="form dice-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          roll(spec);
        }}
      >
        <div class="dice-fields">
          <Field
            id="dice-spec"
            label="Notación"
            type="text"
            value={spec}
            autocomplete="off"
            error={undefined}
            maxLength={64}
            placeholder="1d20+3"
            title="Por ejemplo: 2d20kh1+5>=15, 1d8+3 o 1d6[6-5-4(3)]"
            onInput={setSpec}
          />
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
          <button class="button dice-go" type="submit" aria-disabled={locked ? 'true' : undefined}>
            {byHand ? 'Anotar tirada' : 'Tirar'}
          </button>
        </div>
        {byHand || visibility === 'public' ? null : (
          <p class="form-note">
            El resto de la mesa no verá el resultado, pero sí que has tirado, los dados y para qué.
          </p>
        )}
        <p class="dice-status" role="status">
          {busy ? (byHand ? 'Anotando…' : 'Tirando…') : ''}
        </p>
        <div role="alert">{error ? <p class="form-error">{error}</p> : null}</div>
        <details class="dice-options">
          <summary>Opciones de la tirada y de la mesa</summary>
          {allowPhysical ? (
            <label class="dice-physical">
              <input
                type="checkbox"
                checked={physical}
                onChange={(event) => {
                  setPhysical(event.currentTarget.checked);
                  setProblems([]);
                }}
              />{' '}
              Dado físico
              <span class="dice-sr">: apunta lo que ha salido en dados de verdad</span>
            </label>
          ) : null}
          {byHand ? (
            <>
              <p class="form-note">
                Escribe la notación de los dados que has tirado y apunta lo que salió en cada uno.
                El servidor comprueba las caras y hace la cuenta.
              </p>
              {slots ? (
                <PhysicalFaces
                  slots={slots}
                  typed={typed}
                  problems={problems}
                  onInput={(index, value) => {
                    setTyped((known) => {
                      const next = [...known];
                      next[index] = value;
                      return next;
                    });
                    setProblems([]);
                  }}
                />
              ) : null}
            </>
          ) : (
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
          )}
          {children}
        </details>
      </form>
    </section>
  );
}
