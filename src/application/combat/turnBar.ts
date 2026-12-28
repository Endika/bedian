import type { BoardToken } from '../../domain/board/BoardToken';
import { INNATE_SORCERY, RAGING } from '../../domain/board/tokenConditions';
import { type DistanceUnit, distanceText } from '../../domain/campaign/distanceUnit';
import type { FeatureLeft } from '../../domain/character/ClassFeatures';
import type { Touch } from './attackTargets';
import type { Act, ActionId, CombatEntry, CombatView, Resources } from './CombatGateway';
import {
  ACTION_FIRST,
  ACTION_LABELS,
  ALREADY_ACTIVE,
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
  /** Null when it can. */
  why: string | null;
  touch?: { needs: Touch | 'strike'; pool: number | null };
};

export type SpentChip = { id: keyof typeof ECONOMY_LABELS; text: string };

export type TurnBar = {
  actor: BoardToken;
  slot: readonly { id: string; name: string }[];
  movement: string;
  /** Null when none left or only the action's one. */
  attacks: string | null;
  attack: boolean;
  spent: readonly SpentChip[];
  note: string | null;
  actions: readonly BarAction[];
};

export type BarInputs = {
  tokens: readonly BoardToken[];
  chosenId: string | null;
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

const LASTING: Partial<Record<ActionId, string>> = {
  rage: RAGING,
  'innate-sorcery': INNATE_SORCERY,
};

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
  const lasts = LASTING[id];
  if (lasts && actor.conditions.includes(lasts)) return ALREADY_ACTIVE;
  if (economy === 'action') return left.action ? null : NO_ACTION_LEFT;
  if (economy === 'bonus' && !left.bonus) return NO_BONUS_LEFT;
  return id === 'second-wind' && actor.hpCurrent === actor.hpMax ? AT_FULL_HEALTH : null;
};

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
 * Null unless the slot is theirs (or game master's), its resources were told and the board shows
 * one of its creatures.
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
