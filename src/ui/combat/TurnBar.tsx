import { useEffect, useRef, useState } from 'preact/hooks';
import { type AttackChoice, attackWhy } from '../../application/combat/attackChoices';
import {
  ACTING_WITH,
  ACTION_LABELS,
  NO_TARGETS,
  NOBODY_TO_TOUCH,
  TURN_BAR_LABEL,
} from '../../application/combat/combatTexts';
import { reactionSwitches, switchFor } from '../../application/combat/reactionSwitch';
import { type BarAction, turnBar } from '../../application/combat/turnBar';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { Aim } from '../board/useTableControl';
import { AttackPicker } from './AttackPicker';
import { ReactionSwitch } from './ReactionSwitch';
import { TouchPicker } from './TouchPicker';
import { TurnBarActions } from './TurnBarActions';
import { turnMoves } from './turnMoves';
import type { CombatState } from './useCombat';
import { useTurnFlow } from './useTurnFlow';
import { useWeaponAttacks } from './useWeaponAttacks';

type Props = {
  campaignId: string;
  combat: CombatState;
  tokens: readonly BoardToken[];
  selectedId: string | null;
  userId: string;
  isGm: boolean;
  unit: DistanceUnit;
  /** Null while no board is shown: distances are unknown, so «Atacar» is left out. */
  cellFeet: number | null;
  /** A new value reads the attacks again. */
  sheetSaved: string | null;
  /** While set, the board takes a tap on a creature as the choice. */
  onAim(aim: Aim | null): void;
};

export function TurnBar({
  campaignId,
  combat,
  tokens,
  selectedId,
  userId,
  isGm,
  unit,
  cellFeet,
  sheetSaved,
  onAim,
}: Props) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [more, setMore] = useState(false);
  // A token selected on the board takes over from the one chosen in the list.
  useEffect(() => setChosenId(null), [selectedId]);
  const attackButton = useRef<HTMLButtonElement>(null);
  const bar = turnBar(combat.view, { tokens, chosenId, selectedId, isGm, unit });
  const entry = combat.view?.entries.find(({ current }) => current);
  const turn = `${combat.view?.round}:${entry?.position}`;
  // What was done in a turn is not said in the next one.
  useEffect(() => setSaid(''), [turn]);
  const sheet = useWeaponAttacks(
    campaignId,
    bar?.actor.characterId ?? null,
    bar?.actor.ownerId === userId,
    turn,
    sheetSaved,
  );
  const steps = useTurnFlow(bar !== null, attackButton, onAim);
  const { flow, setFlow, setSure, amount, setAmount, leave } = steps;

  const switches = reactionSwitches(combat.view, { tokens, isGm });
  const held = switchFor(switches, selectedId, bar?.actor.id ?? null);
  const holdSwitch =
    held === null ? null : (
      <ReactionSwitch
        choice={held}
        named={switches.length > 1}
        busy={combat.busy}
        onChange={(hold) => combat.holdReaction(held.tokenId, hold)}
      />
    );
  if (bar === null) {
    return holdSwitch === null ? null : <div class="turn-bar">{holdSwitch}</div>;
  }
  const { actor } = bar;
  const { targets, touched, needs, aimAt, doIt, touch } = turnMoves(steps, {
    combat,
    actor,
    tokens,
    unit,
    cellFeet,
    setSaid,
    focusAttack: () => attackButton.current?.focus(),
  });

  const startAttack = () => {
    const [only] = sheet.choices;
    setFlow(
      sheet.choices.length === 1
        ? { step: 'target', attack: only as AttackChoice }
        : { step: 'attack' },
    );
  };
  const startAction = (action: BarAction) => {
    if (action.touch === undefined) return doIt(action);
    setAmount('');
    setSure(null);
    setFlow({ step: 'touch', action, touch: action.touch });
  };

  return (
    <fieldset class="turn-bar">
      <legend class="visually-hidden">{TURN_BAR_LABEL}</legend>
      {bar.slot.length > 1 ? (
        <label class="turn-bar-actor">
          {ACTING_WITH}{' '}
          <select
            class="control"
            value={actor.id}
            onChange={(event) => setChosenId(event.currentTarget.value)}
          >
            {bar.slot.map(({ id: tokenId, name }) => (
              <option key={tokenId} value={tokenId}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p class="turn-bar-movement">{bar.movement}</p>
      {bar.attacks === null ? null : <p class="turn-bar-attacks">{bar.attacks}</p>}
      <TurnBarActions
        bar={bar}
        canAttack={bar.attack && cellFeet !== null}
        blockedAttack={attackWhy(sheet.sheet)}
        attackButton={attackButton}
        choosing={flow !== null}
        busy={combat.busy}
        more={more}
        onMore={() => setMore(!more)}
        onAttack={flow === null ? startAttack : leave}
        onAction={startAction}
      />
      {bar.spent.length === 0 ? null : (
        <ul class="turn-bar-economy">
          {bar.spent.map(({ id: slot, text }) => (
            <li key={slot} class="turn-bar-chip">
              {text}
            </li>
          ))}
        </ul>
      )}
      {bar.note === null ? null : <p class="turn-bar-note">{bar.note}</p>}
      {holdSwitch}
      {flow?.step === 'touch' ? (
        <TouchPicker
          name={ACTION_LABELS[flow.action.id]}
          targets={touched}
          pool={flow.touch.pool}
          nobody={needs === 'strike' ? NO_TARGETS : NOBODY_TO_TOUCH}
          amount={amount}
          onAmount={setAmount}
          onTarget={(target) => touch(flow.action, target)}
          onLeave={leave}
        />
      ) : null}
      {flow === null || flow.step === 'touch' ? null : (
        <AttackPicker
          attack={flow.step === 'target' ? flow.attack : null}
          attacks={sheet.choices}
          targets={targets}
          canGoBack={sheet.choices.length > 1}
          onAttack={(attack) => setFlow({ step: 'target', attack })}
          onTarget={aimAt}
          onBack={() => {
            setSure(null);
            setFlow({ step: 'attack' });
          }}
          onLeave={leave}
        />
      )}
      <p class="visually-hidden" role="status">
        {said}
      </p>
    </fieldset>
  );
}
