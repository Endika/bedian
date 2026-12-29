import type { AreaTemplate } from '../../domain/board/areaCells';
import type { TokenSide } from '../../domain/board/GridMap';
import type { ClassFeatureId, FeatureLeft } from '../../domain/character/ClassFeatures';
import type { AbilityId } from '../../domain/rules/RuleProfile';

export type CombatError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'forbidden'
  | 'player_not_found'
  | 'not_your_turn'
  | 'board_not_found'
  | 'token_not_found'
  | 'no_combat'
  | 'combat_running'
  | 'not_active_board'
  | 'conflict'
  | 'cannot_act'
  | 'unknown_attack'
  | 'target_not_found'
  | 'invalid_target'
  | 'out_of_range'
  | 'no_line_of_sight'
  | 'nothing_left'
  | 'not_prone'
  | 'unknown_feature'
  | 'no_uses_left'
  | 'action_left'
  | 'already_active'
  | 'not_poisoned'
  | 'too_big'
  | 'at_full_health'
  | 'turn_moved'
  | 'token_down'
  | 'no_foes'
  | 'too_many_groups'
  | 'rate_limited'
  | 'unavailable'
  | 'network'
  | 'unknown';

export type CombatResult<T> = { ok: true; value: T } | { ok: false; error: CombatError };

export type Threat = { tokenId: string; reachFeet: number };

/** Told only to the game master and whoever plays it. */
export type Resources = {
  movementFeet: number;
  movementLeftFeet: number;
  action: boolean;
  bonus: boolean;
  reaction: boolean;
  /** Keeping it means no opportunity attack. */
  holdReaction: boolean;
  /** Among those the viewer sees. */
  threats: readonly Threat[];
  attacksLeft: number;
  features: readonly FeatureLeft[];
};

/** An unseen slot has no label, side or tokens. */
export type CombatEntry = {
  position: number;
  initiative: number | null;
  current: boolean;
  label: string | null;
  side: TokenSide | null;
  tokenIds: readonly string[];
  count: number;
  mine: boolean;
  /** Null for an unseen slot. */
  controller: 'gm' | 'player' | 'companion' | null;
  resources: Resources | null;
  /** In `tokenIds` order; null when not told apart: `resources` then holds for each. */
  creatures: readonly { tokenId: string; resources: Resources }[] | null;
};

export type CombatView = {
  id: string;
  version: number;
  round: number;
  entries: readonly CombatEntry[];
};

export type Standing = { ended: false; round: number; position: number } | { ended: true };

export type StartRequest = {
  campaignId: string;
  /** The same key repeats the same start. */
  requestKey: string;
  tokenIds: readonly string[];
  surprised: readonly string[];
};

export type EndTurnRequest = {
  campaignId: string;
  requestKey: string;
  /** The turn the person saw and ends. */
  round: number;
  position: number;
};

export type HoldRequest = { campaignId: string; tokenId: string; hold: boolean };

export type ActionId = 'dash' | 'disengage' | 'dodge' | 'stand' | ClassFeatureId;

export type Economy = 'action' | 'bonus' | 'reaction';

/** For what the data lack. Game master only. */
export type CustomAttack = {
  bonus: number;
  damage: string;
  damageTypeId: string;
  range: 'melee' | 'ranged';
};

export type AttackSource = { weaponId: string } | { entry: string } | { custom: CustomAttack };

/** On failure: damage, condition or both. */
export type CustomSave = {
  abilityId: AbilityId;
  dc: number;
  damage: string | null;
  damageTypeId: string | null;
  halfOnSuccess: boolean;
  conditionId: string | null;
};

export type SaveSource = { entry: string } | { custom: CustomSave };

/** Standing up spends no action, only movement. */
export type Act =
  | { kind: 'action'; action: ActionId; targetId?: string; amount?: number }
  | { kind: 'attack'; targetId: string; source: AttackSource; economy?: Economy }
  | {
      kind: 'save';
      targetIds: readonly string[];
      source: SaveSource;
      economy?: Economy;
      area?: AreaTemplate;
    };

export type ActRequest = {
  campaignId: string;
  /** The same key repeats that act and nothing else. */
  requestKey: string;
  tokenId: string;
  act: Act;
};

export type AttackOutcome = {
  total: number;
  natural: number;
  /** Null when it could not be judged: not a miss. */
  outcome: 'hit' | 'miss' | 'crit' | null;
  /** A player is told it for the party only. */
  against: number | null;
  /** After defences. */
  damage: number | null;
  fell: 'down' | 'dying' | 'dead' | null;
};

export type SaveOutcome = {
  tokenId: string;
  /** Null when not rolled: it fails without a roll. */
  total: number | null;
  natural: number | null;
  outcome: 'success' | 'failure';
  damage: number | null;
  fell: 'down' | 'dying' | 'dead' | null;
};

export type Acted = {
  round: number;
  position: number;
  attack: AttackOutcome | null;
  saves: readonly SaveOutcome[];
};

export type CombatGateway = {
  /** `'gm'`, `'party'` or a person's id; null when there is no combat. */
  view(campaignId: string, viewer: string): Promise<CombatResult<CombatView | null>>;
  start(request: StartRequest): Promise<CombatResult<Standing & { combatId: string }>>;
  endTurn(request: EndTurnRequest): Promise<CombatResult<Standing>>;
  act(request: ActRequest): Promise<CombatResult<Acted>>;
  end(campaignId: string): Promise<CombatResult<boolean>>;
  /** Also stops keeping it; in or out of its turn. */
  holdReaction(request: HoldRequest): Promise<CombatResult<true>>;
};
