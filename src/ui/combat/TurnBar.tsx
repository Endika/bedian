import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { type AttackChoice, attackWhy } from '../../application/combat/attackChoices';
import { attackResultText } from '../../application/combat/attackResult';
import {
  type TargetChoice,
  targetChoices,
  touchChoices,
} from '../../application/combat/attackTargets';
import type { Act } from '../../application/combat/CombatGateway';
import {
  ACTING_WITH,
  ACTION_LABELS,
  ATTACK_LABEL,
  allyAsk,
  NO_TARGETS,
  NOBODY_TO_TOUCH,
  NOT_A_TARGET,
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
import type { CombatState } from './useCombat';
import { useWeaponAttacks } from './useWeaponAttacks';

type Props = {
  campaignId: string;
  combat: CombatState;
  /** The tokens of the board the person looks at. */
  tokens: readonly BoardToken[];
  selectedId: string | null;
  userId: string;
  isGm: boolean;
  unit: DistanceUnit;
  /** The feet of a cell of the map, or null while no board is shown: the distances are not known, so «Atacar» is left out and the rest of the bar works. */
  cellFeet: number | null;
  /** When a sheet was last saved from this table: the attacks are read again. */
  sheetSaved: string | null;
  /** Told while the person chooses a target, so that the board takes a tap on a creature as the choice; null when they do not. */
  onAim(aim: Aim | null): void;
};

/** Where the person is: none, choosing the attack, choosing the target of the one chosen, or whom a feature touches. */
type Flow =
  | { step: 'attack' }
  | { step: 'target'; attack: AttackChoice }
  | { step: 'touch'; action: BarAction; touch: NonNullable<BarAction['touch']> }
  | null;

/** Over the chat, when the creature of the person has the turn: what it has left, and what it may do about it. */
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
  const [flow, setFlow] = useState<Flow>(null);
  const [sure, setSure] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [more, setMore] = useState(false);
  const id = useId();
  // The last choice wins: a token selected on the board takes over from the one chosen in the list.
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
  const aiming = flow?.step === 'target' || flow?.step === 'touch';
  const choose = useRef<((tokenId: string) => void) | null>(null);

  const leave = () => {
    setSure(null);
    setFlow(null);
    attackButton.current?.focus();
  };

  useEffect(() => {
    if (!aiming) return;
    onAim({ pick: (tokenId) => (choose.current as (tokenId: string) => void)(tokenId) });
    return () => onAim(null);
  }, [aiming, onAim]);

  useEffect(() => {
    if (flow === null) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      leave();
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [flow === null]);

  useEffect(() => {
    if (bar === null) setFlow(null);
  }, [bar === null]);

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
  const targets: readonly TargetChoice[] =
    cellFeet === null ? [] : targetChoices(actor, tokens, unit, cellFeet);

  /** Sends a blow at a creature, once the person is sure when it is of their own side, and says what came of it. */
  const strikeAt = async (target: TargetChoice, act: Act, name: string) => {
    if (target.allied && sure !== target.id) {
      setSure(target.id);
      setSaid(allyAsk(target.name));
      return;
    }
    setSure(null);
    setFlow(null);
    const done = await combat.act(actor.id, act);
    setSaid(
      done === null ? '' : attackResultText(done.attack, { attack: name, target: target.name }),
    );
    attackButton.current?.focus();
  };
  const aimAt = ({ source, name }: AttackChoice, target: TargetChoice) =>
    strikeAt(target, { kind: 'attack', targetId: target.id, source }, name);
  if (flow?.step === 'target') {
    const { attack } = flow;
    choose.current = (tokenId) => {
      const target = targets.find(({ id: known }) => known === tokenId);
      if (target === undefined) setSaid(NOT_A_TARGET);
      else aimAt(attack, target);
    };
  }

  const needs = flow?.step === 'touch' ? flow.touch.needs : null;
  const touched: readonly TargetChoice[] =
    needs === null || cellFeet === null || needs === 'strike'
      ? targets
      : touchChoices(actor, tokens, cellFeet, needs);
  const doIt = async (action: BarAction, aim?: { targetId: string; amount?: number }) => {
    const done = await combat.act(actor.id, { ...action.act, ...aim } as Act);
    setSaid(done === null ? '' : `${ACTION_LABELS[action.id]}: hecho con ${actor.label}.`);
  };
  const touch = async (action: BarAction, target: TargetChoice) => {
    if (needs === 'strike') {
      await strikeAt(
        target,
        { ...action.act, targetId: target.id } as Act,
        ACTION_LABELS[action.id],
      );
      return;
    }
    const points = Number.parseInt(amount, 10);
    setFlow(null);
    await doIt(action, { targetId: target.id, ...(points > 0 && { amount: points }) });
    attackButton.current?.focus();
  };
  if (flow?.step === 'touch') {
    const { action } = flow;
    choose.current = (tokenId) => {
      const target = touched.find(({ id: known }) => known === tokenId);
      if (target === undefined) setSaid(needs === 'strike' ? NOT_A_TARGET : NOBODY_TO_TOUCH);
      else touch(action, target);
    };
  }

  const startAttack = () => {
    const [only] = sheet.choices;
    setFlow(
      sheet.choices.length === 1
        ? { step: 'target', attack: only as AttackChoice }
        : { step: 'attack' },
    );
  };
  const blockedAttack = attackWhy(sheet.sheet);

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
      <div class="turn-bar-actions" data-more={more}>
        {!bar.attack || cellFeet === null ? null : (
          <button
            type="button"
            class="button"
            ref={attackButton}
            aria-haspopup="true"
            aria-expanded={flow !== null}
            aria-disabled={blockedAttack !== null || combat.busy ? 'true' : undefined}
            aria-describedby={blockedAttack === null ? undefined : `${id}-attack`}
            title={blockedAttack ?? undefined}
            onClick={() => {
              if (blockedAttack !== null || combat.busy) return;
              if (flow === null) startAttack();
              else leave();
            }}
          >
            {ATTACK_LABEL}
            {blockedAttack === null ? null : (
              <span class="visually-hidden" id={`${id}-attack`}>
                {` (${blockedAttack})`}
              </span>
            )}
          </button>
        )}
        {bar.actions.map((action) => {
          const { id: what, label, why } = action;
          const blocked = why !== null || combat.busy;
          const reason = `${id}-${what}`;
          return (
            <button
              key={what}
              type="button"
              class="button button-quiet"
              aria-disabled={blocked ? 'true' : undefined}
              aria-describedby={why === null ? undefined : reason}
              title={why ?? undefined}
              onClick={() => {
                if (blocked) return;
                if (action.touch === undefined) return doIt(action);
                setAmount('');
                setSure(null);
                setFlow({ step: 'touch', action, touch: action.touch });
              }}
            >
              {label}
              {why === null ? null : (
                <span class="visually-hidden" id={reason}>
                  {` (${why})`}
                </span>
              )}
            </button>
          );
        })}
        {bar.actions.length > 1 ? (
          <button
            type="button"
            class="button button-quiet turn-bar-more"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            {more ? 'Menos' : 'Más…'}
          </button>
        ) : null}
      </div>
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
