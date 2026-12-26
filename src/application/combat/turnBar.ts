import type { BoardToken } from '../../domain/board/BoardToken';
import { RAGING } from '../../domain/board/tokenConditions';
import { type DistanceUnit, distanceText } from '../../domain/campaign/distanceUnit';
import type { FeatureLeft } from '../../domain/character/ClassFeatures';
import type { Touch } from './attackTargets';
import type { Act, ActionId, CombatEntry, CombatView, Resources } from './CombatGateway';
import {
  ACTION_FIRST,
  ACTION_LABELS,
  ALREADY_RAGING,
  AT_FULL_HEALTH,
  attacksLeftText,
  currentEntry,
  ECONOMY_LABELS,
  movementText,
  NO_ACTION_LEFT,
  NO_BONUS_LEFT,
  NO_MOVEMENT_LEFT,
  NO_MOVEMENT_TO_STAND,
  NO_USES_LEFT,
  STILL_MOVES,
  spentText,
  usesText,
} from './combatTexts';
import { resourcesOf } from './resourcesOf';

export type BarAction = {
  id: ActionId;
  label: string;
  act: Act;
  /** Why it cannot be done now, or null when it can. */
  why: string | null;
  /** Whom it is for, when it is for somebody who is chosen: a creature to strike, or one that needs it. */
  touch?: { needs: Touch | 'strike'; pool: number | null };
};

export type SpentChip = { id: keyof typeof ECONOMY_LABELS; text: string };

/** What the person whose creature has the turn sees and may do about it. */
export type TurnBar = {
  /** The creature that acts: the one chosen of the slot. */
  actor: BoardToken;
  /** The creatures of the slot, which the person chooses among when there are several. */
  slot: readonly { id: string; name: string }[];
  movement: string;
  /** «Queda 1 ataque», or null when none is left or there is only the one of the action. */
  attacks: string | null;
  /** Whether it can attack: a character has a sheet to take its attacks from. */
  attack: boolean;
  /** What is already spent, which is all there is to know of it. */
  spent: readonly SpentChip[];
  /** What is still open once the action and its attacks are gone. */
  note: string | null;
  /** What the action pays for is here only while there is an action. */
  actions: readonly BarAction[];
};

export type BarInputs = {
  /** The tokens of the board the person looks at. */
  tokens: readonly BoardToken[];
  /** The creature of the slot the person chose in the bar, if any. */
  chosenId: string | null;
  /** The token selected on the board: the bar acts with it when it is of the slot. */
  selectedId: string | null;
  isGm: boolean;
  unit: DistanceUnit;
};

const playsIt = (entry: CombatEntry, isGm: boolean): boolean =>
  entry.mine || (isGm && entry.controller === 'gm');

const chip = (id: SpentChip['id'], free: boolean): SpentChip[] =>
  free ? [] : [{ id, text: spentText(ECONOMY_LABELS[id]) }];

const action = (id: ActionId, why: string | null): BarAction => ({
  id,
  label: ACTION_LABELS[id],
  act: { kind: 'action', action: id },
  why,
});

const featureWhy = (
  { id, economy, uses }: FeatureLeft,
  actor: BoardToken,
  left: Resources,
): string | null => {
  if (uses?.left === 0) return NO_USES_LEFT;
  if (id === 'breath-cone' || id === 'breath-line') {
    return left.action || left.attacksLeft > 0 ? null : NO_ACTION_LEFT;
  }
  if (id === 'reckless-attack') return left.action ? null : NO_ACTION_LEFT;
  if (id === 'action-surge') return left.action || left.attacksLeft > 0 ? ACTION_FIRST : null;
  if (id === 'rage' && actor.conditions.includes(RAGING)) return ALREADY_RAGING;
  if (economy === 'action') return left.action ? null : NO_ACTION_LEFT;
  if (economy === 'bonus' && !left.bonus) return NO_BONUS_LEFT;
  return id === 'second-wind' && actor.hpCurrent === actor.hpMax ? AT_FULL_HEALTH : null;
};

/** The features that touch a creature, and which it is for. */
const TOUCHES: Partial<Record<ActionId, Touch | 'strike'>> = {
  'lay-on-hands': 'hurt',
  'cure-poison': 'poisoned',
  'bonus-strike': 'strike',
  'flurry-of-blows': 'strike',
  'flurry-strike': 'strike',
  'breath-cone': 'strike',
  'breath-line': 'strike',
};

const featureAction = (feature: FeatureLeft, actor: BoardToken, left: Resources): BarAction => {
  const label = ACTION_LABELS[feature.id];
  const needs = TOUCHES[feature.id];
  const pool = needs === 'hurt' && feature.uses ? feature.uses.left : null;
  return {
    ...action(feature.id, featureWhy(feature, actor, left)),
    label: feature.uses === null ? label : usesText(label, feature.uses.left),
    ...(needs && { touch: { needs, pool } }),
  };
};

/**
 * The bar of the turn, or null when the person has none to play: the slot in turn must be theirs (or one the
 * game master plays) and the server must have told them what it has left, and the board must show a creature of it.
 */
export function turnBar(combat: CombatView | null, inputs: BarInputs): TurnBar | null {
  const entry = combat === null ? null : currentEntry(combat);
  if (!entry || !playsIt(entry, inputs.isGm)) return null;
  const creatures = entry.tokenIds.flatMap(
    (id) => inputs.tokens.find((token) => token.id === id) ?? [],
  );
  const by = (id: string | null) => creatures.find((token) => token.id === id);
  const actor = by(inputs.chosenId) ?? by(inputs.selectedId) ?? creatures[0];
  const left = actor && resourcesOf(entry, actor.id);
  if (!actor || !left) return null;
  const standWhy = left.movementLeftFeet <= 0 ? NO_MOVEMENT_TO_STAND : null;
  return {
    actor,
    slot: creatures.map(({ id, label }) => ({ id, name: label })),
    movement:
      left.movementLeftFeet <= 0
        ? NO_MOVEMENT_LEFT
        : movementText(
            distanceText(left.movementLeftFeet, inputs.unit),
            distanceText(left.movementFeet, inputs.unit),
          ),
    attacks: left.action && left.attacksLeft === 1 ? null : attacksLeftText(left.attacksLeft),
    attack: actor.characterId !== null && (left.action || left.attacksLeft > 0),
    spent: [
      ...chip('action', left.action),
      ...chip('bonus', left.bonus),
      ...chip('reaction', left.reaction),
    ],
    note: left.action || left.attacksLeft > 0 || left.movementLeftFeet <= 0 ? null : STILL_MOVES,
    actions: [
      ...(actor.conditions.includes('prone') ? [action('stand', standWhy)] : []),
      ...(left.action
        ? [action('dash', null), action('disengage', null), action('dodge', null)]
        : []),
      ...left.features.map((feature) => featureAction(feature, actor, left)),
    ],
  };
}
