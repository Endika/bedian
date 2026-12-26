import type { AttackChoice } from '../../application/combat/attackChoices';
import { attackResultText } from '../../application/combat/attackResult';
import {
  type TargetChoice,
  targetChoices,
  touchChoices,
} from '../../application/combat/attackTargets';
import type { Act } from '../../application/combat/CombatGateway';
import {
  ACTION_LABELS,
  allyAsk,
  NOBODY_TO_TOUCH,
  NOT_A_TARGET,
} from '../../application/combat/combatTexts';
import type { BarAction, TurnBar } from '../../application/combat/turnBar';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { CombatState } from './useCombat';
import type { TurnFlow } from './useTurnFlow';

type Turn = {
  combat: CombatState;
  actor: TurnBar['actor'];
  tokens: readonly BoardToken[];
  unit: DistanceUnit;
  cellFeet: number | null;
  setSaid(text: string): void;
  focusAttack(): void;
};

/**
 * What the creature in turn may do to others with the step the person is at, and whom it may do it to. A
 * creature picked on the board from now on goes through the same.
 */
export function turnMoves(
  { flow, setFlow, sure, setSure, amount, choose }: TurnFlow,
  { combat, actor, tokens, unit, cellFeet, setSaid, focusAttack }: Turn,
) {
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
    focusAttack();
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
    focusAttack();
  };
  if (flow?.step === 'touch') {
    const { action } = flow;
    choose.current = (tokenId) => {
      const target = touched.find(({ id: known }) => known === tokenId);
      if (target === undefined) setSaid(needs === 'strike' ? NOT_A_TARGET : NOBODY_TO_TOUCH);
      else touch(action, target);
    };
  }

  return { targets, touched, needs, aimAt, doIt, touch };
}
