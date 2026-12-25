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

/** A creature the viewer sees that would attack the one it is told of if it walked out of its reach. */
export type Threat = { tokenId: string; reachFeet: number };

/** What a creature has left of its turn; only the game master and whoever plays it are told. */
export type Resources = {
  movementFeet: number;
  movementLeftFeet: number;
  action: boolean;
  bonus: boolean;
  reaction: boolean;
  /** Whether the person keeps the reaction for something else, so that the creature makes no opportunity attack. */
  holdReaction: boolean;
  /** Who would attack it if it walked out of their reach, among the creatures the viewer sees. */
  threats: readonly Threat[];
  attacksLeft: number;
  /** What its classes let it do in its turn, with the uses it has left. */
  features: readonly FeatureLeft[];
};

/** A slot of the order as the viewer is told it: a slot the viewer does not see has no label, side or tokens. */
export type CombatEntry = {
  position: number;
  initiative: number | null;
  current: boolean;
  label: string | null;
  side: TokenSide | null;
  tokenIds: readonly string[];
  /** How many creatures of the slot the viewer sees. */
  count: number;
  mine: boolean;
  /** Who plays the slot; null for one the viewer does not see. */
  controller: 'gm' | 'player' | 'companion' | null;
  resources: Resources | null;
  /** What each creature of the slot has left, in the order of `tokenIds`; null when the server does not say, and `resources` is then every creature's. */
  creatures: readonly { tokenId: string; resources: Resources }[] | null;
};

export type CombatView = {
  id: string;
  version: number;
  round: number;
  entries: readonly CombatEntry[];
};

/** Where a combat stands after the server moved it. */
export type Standing = { ended: false; round: number; position: number } | { ended: true };

export type StartRequest = {
  campaignId: string;
  /** One per attempt of the person: asking again with the same key repeats the same start. */
  requestKey: string;
  tokenIds: readonly string[];
  surprised: readonly string[];
};

export type EndTurnRequest = {
  campaignId: string;
  requestKey: string;
  /** The turn the person saw, which is the one they end. */
  round: number;
  position: number;
};

export type HoldRequest = { campaignId: string; tokenId: string; hold: boolean };

/** What a creature does in its turn that is not an attack. */
export type ActionId = 'dash' | 'disengage' | 'dodge' | 'stand' | ClassFeatureId;

export type Economy = 'action' | 'bonus' | 'reaction';

/** An attack made up on the spot, for what the data do not hold. Only the game master may. */
export type CustomAttack = {
  bonus: number;
  damage: string;
  damageTypeId: string;
  range: 'melee' | 'ranged';
};

/** What an attack is made with: a weapon of the sheet of a character, an entry of a stat block by its name, or one made up. */
export type AttackSource = { weaponId: string } | { entry: string } | { custom: CustomAttack };

/** A saving throw made up on the spot: what happens on a failure is the damage, the condition, or both. */
export type CustomSave = {
  abilityId: AbilityId;
  dc: number;
  damage: string | null;
  damageTypeId: string | null;
  halfOnSuccess: boolean;
  conditionId: string | null;
};

export type SaveSource = { entry: string } | { custom: CustomSave };

/** What the person asks of the creature of the turn. Standing up spends no action, only movement. */
export type Act =
  | { kind: 'action'; action: ActionId; targetId?: string; amount?: number }
  | { kind: 'attack'; targetId: string; source: AttackSource; economy?: Economy }
  | {
      kind: 'save';
      targetIds: readonly string[];
      source: SaveSource;
      economy?: Economy;
      /** Where the effect reaches, which only draws it: the targets are the ones named. */
      area?: AreaTemplate;
    };

export type ActRequest = {
  campaignId: string;
  /** One per act the person asks for: asking again with the same key repeats that act and nothing else. */
  requestKey: string;
  /** The creature of the slot in turn that acts. */
  tokenId: string;
  act: Act;
};

/** What the attack came to, as far as the server tells the person who made it. */
export type AttackOutcome = {
  total: number;
  natural: number;
  /** Null when it could not be judged against what was hit: that is not a miss. */
  outcome: 'hit' | 'miss' | 'crit' | null;
  /** The armour class it was rolled against; the server tells a player that of the party only. */
  against: number | null;
  /** What the target lost after its defences, when the attack did damage. */
  damage: number | null;
  fell: 'down' | 'dying' | 'dead' | null;
};

/** What a saving throw came to for one creature. */
export type SaveOutcome = {
  tokenId: string;
  /** Null when it was not rolled: a creature that fails without a roll. */
  total: number | null;
  natural: number | null;
  outcome: 'success' | 'failure';
  damage: number | null;
  fell: 'down' | 'dying' | 'dead' | null;
};

/** Where the combat stands once the act is done, and what the attack or the saving throws came to when the act was one. */
export type Acted = {
  round: number;
  position: number;
  attack: AttackOutcome | null;
  saves: readonly SaveOutcome[];
};

/** The combat of a table: what each person is told of it, and how it is started, passed on and ended. */
export type CombatGateway = {
  /** The combat as `viewer` (`'gm'`, `'party'` or the id of a person) is told it, or null when there is none. */
  view(campaignId: string, viewer: string): Promise<CombatResult<CombatView | null>>;
  start(request: StartRequest): Promise<CombatResult<Standing & { combatId: string }>>;
  endTurn(request: EndTurnRequest): Promise<CombatResult<Standing>>;
  act(request: ActRequest): Promise<CombatResult<Acted>>;
  /** Whether there was a combat to end. */
  end(campaignId: string): Promise<CombatResult<boolean>>;
  /** Keeps the reaction of a creature of the order for something else (or stops), whenever, in its turn or out of it. */
  holdReaction(request: HoldRequest): Promise<CombatResult<true>>;
};
