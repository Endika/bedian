// Generated from src/server/ai/gmTurnHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { statusOf } from '../../domain/board/vitalStatus.ts';
import { isFoeInSight, isHelpless } from '../combat/foesInSight.ts';
import { isUp } from '../combat/standing.ts';
import { restrictToCombatant } from './combatantToolRunner.ts';
import { isGameMasterOfBoard } from './gmAccess.ts';
import { parseGmBody } from './gmBody.ts';
import type { GmScene, GmTurnDeps, ToolCall, TurnLimits } from './gmPorts.ts';
import {
  createToolRunner,
  type ToolResult,
  type ToolRunner,
  type ToolRunnerDeps,
} from './gmToolRunner.ts';
import { namedObjects, namesOf } from './proposalNames.ts';
import type { ProposalStore } from './proposalPorts.ts';
import { fail, succeed } from './toolResult.ts';
import { playTurn, type TurnReply, type TurnStop } from './turnLoop.ts';

/**
 * Four steps are enough to move, ask for a roll, read the result and narrate; a model that needs more
 * is going in circles. 8 calls in one answer is a full round of a scene. 60 s of waiting for the
 * model is under half of the 150 s that an Edge Function may take to answer, which leaves room for
 * the one step that may start just before the limit (the Bedrock adapter must give up on a single
 * call within 30 s). 50 000 micro-USD is 0.05 USD, about 10 000 tokens read and 1 000 written.
 */
export const DEFAULT_TURN_LIMITS: TurnLimits = {
  maxSteps: 4,
  maxCallsPerStep: 8,
  timeBudgetMs: 60_000,
  estimateMicrousd: 50_000,
};

/** What one Bedrock call may write: the narration and its tool calls, about the 1 000 tokens the estimate counts. */
export const GM_MAX_OUTPUT_TOKENS = 1_024;

/** One Bedrock call gives up after 30 s, as `DEFAULT_TURN_LIMITS` expects, half of the turn's time budget. */
export const GM_CALL_TIMEOUT_MS = 30_000;

/** What a table with a copilot gets instead of a turn: a proposal that only its gm reads. */
export type ProposedReply = {
  ok: true;
  actor: 'ia';
  proposed: true;
  proposalId: string;
  steps: number;
  stop: TurnStop;
};

/** The reply of a game master's turn. */
export type GmTurnReply = TurnReply | ProposedReply | { ok: false; error: 'human_gm' };

export type GmTurnHandlerDeps<Tool extends { name: string }> = GmTurnDeps<Tool> &
  Omit<ToolRunnerDeps, 'boards'> & {
    proposals: ProposalStore;
    /** What the model is offered in a combat, in place of `tools`. */
    combatTools: readonly Tool[];
  };

/** The combat a step is played in: which turn it is, and whether the step plays that turn, so that it acts only with its creatures. */
export type CombatTurn = {
  combatId: string;
  round: number;
  position: number;
  plays: boolean;
};

/** What a turn that is already allowed needs besides its scene: who plays it, where, and how far it may go. */
export type GmTurnContext = {
  userId: string;
  campaignId: string;
  boardId: string;
  /** What the person said or did to prompt the turn, kept with a proposal. */
  input: string | null;
  limits: TurnLimits;
  /** What the table read lately: a narration that repeats it is dropped. */
  earlier?: readonly string[] | undefined;
  /** Set for a step played in a combat, which is offered the tools of a combat. */
  combat?: CombatTurn | undefined;
  /** Names the step, so that a step tried again makes the same keys. */
  stepKey?: string | undefined;
  /** What the players have written that this step answers: the turn is not given up unless they say so. */
  wrote?: string | undefined;
  /** Asks for the turn of the player to pass when the step is over; set only for a step that answers a player in their turn. */
  endTurn?: (() => void) | undefined;
};

const END_TURN = 'end_turn';

/** What a character does in its turn: refused, it is put right before the turn ends. */
const ACTS: ReadonlySet<string> = new Set(['move_token', 'attack', 'force_save', 'take_action']);

/** What makes a spell happen, once its slot is spent. */
const RESOLVES: ReadonlySet<string> = new Set([
  'attack',
  'force_save',
  'apply_damage',
  'heal',
  'set_condition',
]);
const RESOLVE_IT =
  'the slot is spent and nothing of the spell has happened yet. If it hurts, heals or puts a condition on somebody, call now the tool that does it (attack, force_save, apply_damage with its dice, heal or set_condition) and then end the turn; if it does none of that, end it now';

const PUT_IT_RIGHT =
  'what the character tried just before was refused, so its turn is not over: put it right as the refusal says and then end the turn, or end it now if it cannot be done';

const NOT_GIVEN_UP =
  'the player has not written that the turn is over: it goes on, so tell what has happened and ask what else the character does';

/** The words a player gives the turn up with; the button of the table does it for whoever uses others. */
const GIVES_UP =
  /(?<!\p{L})((termin|acab)(o|amos|ad[oa]|ar)(?! con)|finali(zo|zamos|zar)|(pas(o|amos)|cedo|list[oa]|fin)(?=\s*(\p{P}|$|(el|mi) turno))|nada m[aá]s|es todo|ya est[aá]|(end|pass) my turn|done)(?!\p{L})/iu;

/** What a blow is played with by a model that has no attack at hand yet, in the answer that starts a combat. */
const LOOSE_BLOWS = new Set(['request_roll', 'creature_roll', 'apply_damage']);
const WAITS_ITS_TURN =
  'the combat has just begun and initiative says who acts first: the blow that started it is made in the turn of who strikes it. Roll nothing now: tell how the fight breaks out, and no result of any blow';

const ROLLS = new Set(['request_roll', 'creature_roll']);
const MAYBE_TAKEN =
  'nobody rolled this damage in this turn. If a blow or a saving throw already told dealt it, it is off the hit points: do not apply it. Only if it is damage nobody has taken yet, send its "dice", or this same call again when it is fixed';

const MAYBE_UNCAST =
  'no spell has been cast in this turn. If a spell of a character heals this, call cast_spell first, which spends its slot, and then heal with its modifier in the dice, such as "2d8+4"; if it is a potion or anything else, send this same call again';

const SPARED =
  'at this table no foe strikes a character who lies at 0 hit points: it turns to someone still standing, or robs, captures or leaves the fallen';

const stillStanding = (names: string): string =>
  `${names} still on their feet, not fallen nor surrendered, whatever was told: go on with the fight. Only if it is over by words, or because one side leaves, call it again`;

const UP_AND_FIGHTING =
  ', on their feet and able to fight. If the recent turns told a fall, they were wrong: tell how they get up or show they were never beaten, and call attack, force_save or move_token now';

/** What is handed over: the same call twice in a turn is the model sending it again, never a second one. */
const HANDS_OVER = new Set(['give_item', 'take_item', 'change_coins', 'give_homebrew']);
const ALREADY_DONE = 'this same call went well before in this turn: never send it again';

const NOBODY_ROLLS =
  'no character rolls in the turn of a creature: it strikes with attack and asks for saving throws with force_save';

/** The tools that do what they are asked and nothing else, so the model can narrate them before it reads the answer. */
const FORESEEN = new Set<string | null>([
  'heal',
  'stabilize',
  'take_action',
  'take_item',
  END_TURN,
]);

/** A turn given up with nothing to read in what came of it: asking the model again would only write it twice. */
const closes = (results: readonly ToolResult[]): boolean =>
  results.some(({ name }) => name === END_TURN) &&
  results.every(({ ok, name }) => ok && FORESEEN.has(name));

const withoutEndTurn = <Tool extends { name: string }>(tools: readonly Tool[]): readonly Tool[] =>
  tools.filter(({ name }) => name !== END_TURN);

export type GmTurnScene = Pick<
  GmScene,
  'blocks' | 'speakerIds' | 'hiddenSpeakerIds' | 'unseenSpeakerIds' | 'names' | 'sparesFallen'
>;

const toolsOf = <Tool extends { name: string }>(
  { tools, combatTools }: Pick<GmTurnHandlerDeps<Tool>, 'tools' | 'combatTools'>,
  { combat, endTurn }: GmTurnContext,
): readonly Tool[] => {
  if (!combat) return tools;
  return endTurn ? combatTools : withoutEndTurn(combatTools);
};

/**
 * Plays the turn of the game master in a scene, as `context.userId`. The caller has already decided
 * that this person may ask for it: nothing is checked here.
 */
export function playGmTurn<Tool extends { name: string }>(
  deps: GmTurnHandlerDeps<Tool>,
  context: GmTurnContext,
  scene: GmTurnScene,
): Promise<TurnReply> {
  const { combat } = context;
  const speakers = new Set(scene.speakerIds);
  const play = createToolRunner(deps);
  let refused = false;
  let cast = false;
  const endTurn = async (call: ToolCall) => {
    const turn = await deps.combat.turn(context.campaignId);
    if (!context.endTurn || !turn?.tokenIds.includes(call.args.tokenId as string)) {
      return fail(call, 'not_your_turn');
    }
    if (context.wrote && !GIVES_UP.test(context.wrote)) {
      return fail(call, 'not_given_up', {}, NOT_GIVEN_UP);
    }
    if (refused) {
      refused = false;
      return fail(call, 'act_refused', {}, PUT_IT_RIGHT);
    }
    if (cast) {
      cast = false;
      return fail(call, 'spell_undone', {}, RESOLVE_IT);
    }
    context.endTurn();
    return succeed(call, { ends: true });
  };
  const strikesFallen = async ({ name, args }: ToolCall): Promise<boolean> => {
    if (!scene.sparesFallen || name !== 'attack') return false;
    const tokens = await deps.combat.tokens(context.campaignId);
    const byId = (id: unknown) => tokens.find((token) => token.id === id);
    const target = byId(args.targetId);
    return (
      byId(args.tokenId)?.side === 'foe' &&
      target !== undefined &&
      target.characterId !== null &&
      statusOf(target) !== 'up'
    );
  };
  let endDoubted = false;
  const foesLeft = async (): Promise<string> =>
    (await deps.combat.tokens(context.campaignId))
      .filter(isFoeInSight)
      .map(({ label }) => label)
      .join(', ');
  const upInTurn = async (): Promise<string | undefined> => {
    const turn = await deps.combat.turn(context.campaignId);
    const tokens = await deps.combat.tokens(context.campaignId);
    const up = tokens
      .filter(
        (token) =>
          turn?.tokenIds.includes(token.id) &&
          token.hpCurrent !== null &&
          isUp(token) &&
          !isHelpless(token),
      )
      .map(({ label, hpCurrent }) => `${label} has ${hpCurrent} hit points left`);
    return up.length === 0 ? undefined : `${up.join(', ')}${UP_AND_FIGHTING}`;
  };
  let healingDoubted = false;
  let began = false;
  let rolled = false;
  const doubted = new Set<string>();
  const handed = new Set<string>();
  const run: ToolRunner = async (table, call) => {
    if (call.name === END_TURN) return endTurn(call);
    if (began && LOOSE_BLOWS.has(call.name)) return fail(call, 'combat_began', {}, WAITS_ITS_TURN);
    if (call.name === 'end_combat' && !endDoubted) {
      endDoubted = true;
      const left = await foesLeft();
      if (left !== '') return fail(call, 'foes_standing', {}, stillStanding(left));
    }
    const sent = JSON.stringify([call.name, call.args]);
    if (handed.has(sent)) return fail(call, 'already_done', {}, ALREADY_DONE);
    if (await strikesFallen(call)) return fail(call, 'target_fell', {}, SPARED);
    const tokenId = call.args.tokenId as string;
    const unrolled = call.name === 'apply_damage' && call.args.dice === undefined && !rolled;
    if (context.combat && unrolled && !doubted.has(tokenId)) {
      doubted.add(tokenId);
      return fail(call, 'maybe_taken', {}, MAYBE_TAKEN);
    }
    if (call.name === 'heal' && call.args.dice !== undefined && !healingDoubted) {
      healingDoubted = true;
      return fail(call, 'maybe_uncast', {}, MAYBE_UNCAST);
    }
    const result = await play(table, call);
    if (ACTS.has(call.name)) refused = !result.ok;
    if (result.ok && HANDS_OVER.has(call.name)) handed.add(sent);
    if (result.ok && call.name === 'cast_spell') {
      cast = true;
      healingDoubted = true;
    }
    if (result.ok && RESOLVES.has(call.name)) cast = false;
    if (result.ok && call.name === 'start_combat') began = true;
    if (result.ok && ROLLS.has(call.name)) rolled = true;
    if (result.ok && call.name === 'reveal' && scene.hiddenSpeakerIds?.includes(tokenId)) {
      speakers.add(tokenId);
    }
    const inSight = result.data.nowInSight;
    if (typeof inSight === 'string') {
      const seen = scene.unseenSpeakerIds?.filter((id) => inSight.includes(id));
      seen?.forEach((id) => {
        speakers.add(id);
      });
    }
    if (result.data.maySpeak === true) {
      speakers.add(result.data.tokenId as string);
    }
    return result;
  };
  const ofCreature: ToolRunner = async (table, call) =>
    call.name === 'request_roll' ? fail(call, 'not_your_turn', {}, NOBODY_ROLLS) : run(table, call);
  return playTurn(
    { ...deps, limits: context.limits, tools: toolsOf(deps, context) },
    {
      userId: context.userId,
      campaignId: context.campaignId,
      boardId: context.boardId,
      role: 'gm',
      blocks: scene.blocks,
      validateNarration: (raw) => deps.validateNarration(raw, [...speakers]),
      run: combat?.plays ? restrictToCombatant(ofCreature, deps.combat, combat) : run,
      names: scene.names,
      earlier: context.earlier,
      stepKey: context.stepKey,
      maySayNothing: combat?.plays === true,
      ...(combat?.plays ? { ifIdle: upInTurn } : {}),
      closes,
    },
  );
}

/**
 * The turn of a table with a copilot: nothing is shown or run, the model answers once, or twice if
 * the code refuses its narration, and its narration and its valid calls are kept as a proposal.
 */
export async function proposeGmTurn<Tool extends { name: string }>(
  deps: GmTurnHandlerDeps<Tool>,
  context: GmTurnContext,
  scene: GmTurnScene,
): Promise<ProposedReply | Extract<TurnReply, { ok: false }>> {
  const calls: ToolCall[] = [];
  const defer: ToolRunner = async (_context, call) => {
    calls.push(call);
    // Stryker disable next-line ObjectLiteral,BooleanLiteral: equivalent, the step that defers calls ends the proposal, so what a deferred call answers is never read
    return { id: call.id, name: call.name, ok: true, data: { deferred: true } };
  };
  const turn = await playTurn(
    {
      ...deps,
      limits: { ...context.limits, maxSteps: 2 },
      tools: toolsOf(deps, { ...context, endTurn: undefined }),
    },
    {
      userId: context.userId,
      campaignId: context.campaignId,
      boardId: context.boardId,
      role: 'gm',
      blocks: scene.blocks,
      validateNarration: (raw) => deps.validateNarration(raw, scene.speakerIds),
      run: defer,
      earlier: context.earlier,
      endsAtAcceptedNarration: true,
    },
  );
  if (!turn.ok) return turn;
  if (turn.blocks.length === 0 && calls.length === 0) return { ok: false, error: 'invalid_reply' };
  const board = await deps.boards.load(context.boardId);
  const saved = await deps.proposals.create({
    campaignId: context.campaignId,
    boardId: context.boardId,
    requestedBy: context.userId,
    input: context.input,
    blocks: turn.blocks,
    calls,
    names: board ? namesOf([...board.tokens, ...namedObjects(board.map)], turn.blocks, calls) : {},
  });
  if (!saved.ok) return { ok: false, error: 'unavailable' };
  return {
    ok: true,
    actor: 'ia',
    proposed: true,
    proposalId: saved.id,
    steps: turn.steps,
    stop: turn.stop,
  };
}

/**
 * One turn of the game master. Only a game master of the campaign may ask for it, and the board must
 * be the campaign's: anyone else gets `not_found`. The turn itself is played by `playGmTurn`, or
 * proposed by `proposeGmTurn` with a copilot (`copiloto`), whose proposal the gm approves, corrected
 * or not, or discards.
 */
export function createGmTurnHandler<Tool extends { name: string }>(deps: GmTurnHandlerDeps<Tool>) {
  return async (userId: string, body: unknown): Promise<GmTurnReply> => {
    const request = parseGmBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if (!(await isGameMasterOfBoard(deps, userId, request.campaignId, request.boardId))) {
      return { ok: false, error: 'not_found' };
    }
    const scene = await deps.scenes.load({ ...request, userId });
    if (!scene) return { ok: false, error: 'not_found' };
    if (scene.gmMode === 'humano') return { ok: false, error: 'human_gm' };
    const context = { ...request, userId, limits: deps.limits };
    return scene.gmMode === 'copiloto'
      ? proposeGmTurn(deps, context, scene)
      : playGmTurn(deps, context, scene);
  };
}
