import type { BoardToken } from '../../domain/board/BoardToken';
import { type DistanceUnit, distanceText } from '../../domain/campaign/distanceUnit';
import type { Act, ActionId, CombatEntry, CombatView } from './CombatGateway';
import {
  ACTION_LABELS,
  ACTION_SPENT,
  attacksLeftText,
  currentEntry,
  ECONOMY_LABELS,
  economyText,
  movementText,
  NO_ATTACKS_LEFT,
  NO_MOVEMENT_TO_STAND,
} from './combatTexts';
import { resourcesOf } from './resourcesOf';

export type BarAction = {
  id: ActionId;
  label: string;
  act: Act;
  /** Why it cannot be done now, or null when it can. */
  why: string | null;
};

export type EconomyChip = { id: keyof typeof ECONOMY_LABELS; text: string; spent: boolean };

/** What the person whose creature has the turn sees and may do about it. */
export type TurnBar = {
  /** The creature that acts: the one chosen of the slot. */
  actor: BoardToken;
  /** The creatures of the slot, which the person chooses among when there are several. */
  slot: readonly { id: string; name: string }[];
  movement: string;
  /** «Queda 1 ataque», or null when none is left. */
  attacks: string | null;
  /** The attack of a character, which has a sheet to take its attacks from; null for a creature without one. */
  attack: { why: string | null } | null;
  economy: readonly EconomyChip[];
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

const chip = (id: EconomyChip['id'], free: boolean): EconomyChip => ({
  id,
  spent: !free,
  text: economyText(ECONOMY_LABELS[id], !free),
});

const action = (id: ActionId, why: string | null): BarAction => ({
  id,
  label: ACTION_LABELS[id],
  act: { kind: 'action', action: id },
  why,
});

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
  const spentWhy = left.action ? null : ACTION_SPENT;
  const standWhy = left.movementLeftFeet <= 0 ? NO_MOVEMENT_TO_STAND : null;
  return {
    actor,
    slot: creatures.map(({ id, label }) => ({ id, name: label })),
    movement: movementText(
      distanceText(left.movementLeftFeet, inputs.unit),
      distanceText(left.movementFeet, inputs.unit),
    ),
    attacks: attacksLeftText(left.attacksLeft),
    attack:
      actor.characterId === null
        ? null
        : { why: left.action || left.attacksLeft > 0 ? null : NO_ATTACKS_LEFT },
    economy: [
      chip('action', left.action),
      chip('bonus', left.bonus),
      chip('reaction', left.reaction),
    ],
    actions: [
      ...(actor.conditions.includes('prone') ? [action('stand', standWhy)] : []),
      action('dash', spentWhy),
      action('disengage', spentWhy),
      action('dodge', spentWhy),
    ],
  };
}
