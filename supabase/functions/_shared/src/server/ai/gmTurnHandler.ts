// Generated from src/server/ai/gmTurnHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { statusOf } from '../../domain/board/vitalStatus.ts';
import { isFoeInSight, isHelpless } from '../combat/foesInSight.ts';
import { isUp } from '../combat/standing.ts';
import { restrictToCombatant } from './combatantToolRunner.ts';
import { isGameMasterOfBoard } from './gmAccess.ts';
import { parseGmBody } from './gmBody.ts';
import type { GmScene, GmTurnDeps, ToolCall, TurnLimits } from './gmPorts.ts';
import { createToolRunner, type ToolRunnerDeps } from './gmToolRunner.ts';
import { madeUp, wasWhole } from './oncePerSpell.ts';
import { namedObjects, namesOf } from './proposalNames.ts';
import type { ProposalStore } from './proposalPorts.ts';
import { castsFromAside, saidToMove, saysDisengage, saysTwoWalks } from './saidToMove.ts';
import { fail, succeed, type ToolResult, type ToolRunner } from './toolResult.ts';
import { playTurn, type TurnPlay, type TurnReply, type TurnStop } from './turnLoop.ts';

/** Keeps a turn under an Edge Function's 150 s; the estimate is 10 000 tokens read, 1 000 written. */
export const DEFAULT_TURN_LIMITS: TurnLimits = {
  maxSteps: 6,
  maxCallsPerStep: 8,
  timeBudgetMs: 60_000,
  estimateMicrousd: 50_000,
};

/** Matches the 1 000 written tokens of the estimate. */
export const GM_MAX_OUTPUT_TOKENS = 1_024;

/** Half of the turn's time budget, as `DEFAULT_TURN_LIMITS` expects. */
export const GM_CALL_TIMEOUT_MS = 30_000;

/** With a copilot, the turn is a proposal that only the GM reads. */
export type ProposedReply = {
  ok: true;
  actor: 'ia';
  proposed: true;
  proposalId: string;
  steps: number;
  stop: TurnStop;
};

export type GmTurnReply = TurnReply | ProposedReply | { ok: false; error: 'human_gm' };

export type GmTurnHandlerDeps<Tool extends { name: string }> = GmTurnDeps<Tool> &
  Omit<ToolRunnerDeps, 'boards'> & {
    proposals: ProposalStore;
    /** Replaces `tools` in a combat. */
    combatTools: readonly Tool[];
  };

/** `plays`: the step plays that turn, so it acts only with its creatures. */
export type CombatTurn = {
  combatId: string;
  round: number;
  position: number;
  plays: boolean;
};

export type GmTurnContext = {
  userId: string;
  campaignId: string;
  boardId: string;
  /** Kept with a proposal. */
  input: string | null;
  limits: TurnLimits;
  /** A narration that repeats one of these is dropped. */
  earlier?: readonly string[] | undefined;
  combat?: CombatTurn | undefined;
  /** A retried step makes the same keys. */
  stepKey?: string | undefined;
  /** What players wrote that this step answers: the turn is not given up unless they say so. */
  wrote?: string | undefined;
  /** The scene as it is now, on the board the party has gone to. */
  reload?: ((boardId: string) => Promise<GmTurnScene | null>) | undefined;
  onStep?: TurnPlay['onStep'];
  /** Only for a step that answers a player in their turn. */
  endTurn?: (() => void) | undefined;
};

const END_TURN = 'end_turn';

/** What the party sees is another thing after these. */
const CHANGES_SCENE: ReadonlySet<string> = new Set(['move_token', 'go_to_place']);

/** A refused one is put right before the turn ends. */
const ACTS: ReadonlySet<string> = new Set(['move_token', 'attack', 'force_save', 'take_action']);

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

const ONLY_TOLD =
  'no call was sent, so nothing that the answer tells has happened: no blow, no spell, no step and no end of the turn. Send now the calls of what the player does, and end_turn if they give the turn up; if they only speak, tell it again with no deed in it';

const WALK_THEM =
  'the player has written that their character moves, and it has not moved: send move_token now, with their words in "said", to the place they name; it walks as far as it gets, though it does not reach it in this turn. A blow that it may take on the way is theirs to risk: do not ask about it. Then do the rest of what they wrote';

const WALK_TOO =
  'the calls that went well stand, so send none of them again, but the player has also written of a walk of their character that has not been made. Whoever has spent the action, or all of its attacks, can still walk, before, between or after its blows: send move_token now, with their words in "said", to the place they name. A blow that it may take on the way is theirs to risk: do not ask about it. Then do what is left of what they wrote as far as the turn allows, another attack too if "attacksLeft" said so, and tell in few words what it does not. If their words tell of no walk of their character, move nobody and tell the same as before, with no word of this doubt';

const ALL_REFUSED =
  'every call was refused, so nothing that the answer tells has happened: nobody has walked, opened, struck or taken anything. Send now the calls that do what the player said, move_token first for who has to walk; if it cannot be done, tell only that';

/** What these say is a question for the player, not a call to put right. */
const ASKS_FIRST: ReadonlySet<string> = new Set(['not_said_to_move', 'friends_there']);
const NOT_SAID_TO_MOVE =
  'the player has not said that their character moves, and a walk may cost it a blow: it stays where it is. If their words do say that they move, step back or come closer, send it again with those words in "said", copied as they wrote them. Words that only strike, cast or aim at somebody, hand to hand too, say no walk. If there are none, move nobody: tell what cannot be done from there and ask whether they move or do something else';

const DISENGAGE_FIRST =
  '"destrabarse" is the action "disengage", and without it whoever they leave strikes them: send take_action with "disengage" first, or the feature of theirs that disengages with the bonus action, and then walk. If they have no action left, tell them so and ask; if they walk all the same, send this same call again';

const CAST_FIRST =
  'they step aside to cast from there: send cast_spell first, with "sparesFriends" if they would hurt no friend, and only if it is refused walk to the first of its "cellsThatServe". If it is no spell of an area, send this same call again';

const ASK_THEM =
  'the player waits for a question: tell it again in few words, and end by asking whether they do it all the same, move or do something else';

/** Words a player gives up the turn with (the table's button does it otherwise). */
const GIVES_UP =
  /(?<!\p{L})((termin|acab)(o|amos|ad[oa]|ar)(?! con)|finali(zo|zamos|zar)|(pas(o|amos)|cedo|list[oa]|fin)(?=\s*(\p{P}|$|(el|mi) turno))|nada m[aá]s|es todo|ya est[aá]|(end|pass) my turn|done)(?!\p{L})/iu;

/** A model with no attack at hand uses these as the blow that starts a combat. */
const LOOSE_BLOWS = new Set(['request_roll', 'creature_roll', 'apply_damage']);
const WAITS_ITS_TURN =
  'the combat has just begun and initiative says who acts first: the blow that started it is made in the turn of who strikes it. Roll nothing now: tell how the fight breaks out, and no result of any blow';

const ROLLS = new Set(['request_roll', 'creature_roll']);
const MAYBE_TAKEN =
  'nobody rolled this damage in this turn. If a blow or a saving throw already told dealt it, it is off the hit points: do not apply it. Only if it is damage nobody has taken yet, send its "dice", or this same call again when it is fixed';

const MAYBE_UNCAST =
  'no spell has been cast in this turn. If a spell of a character heals this, call cast_spell first, which spends its slot, and then heal with its modifier in the dice, such as "2d8+4"; if it is a potion or anything else, send this same call again';

const MAYBE_A_SPELL =
  'if this is a spell that its sheet lists as "whole", call cast_spell alone, which does all of it with the numbers of the sheet; for any other spell of level 1 or more call cast_spell first. If it is no spell, or a cantrip that is not whole, send this same call again';

const NOT_FALLEN =
  'a blow only brings down who is left at 0 hit points, and the server does it: this one has hit points left and is up. Tell it hurt at most. Only if a spell of sleep, a poison or the like puts it to sleep, send this same call again';

const SPARED =
  'at this table no foe strikes a character who lies at 0 hit points: it turns to someone still standing, or robs, captures or leaves the fallen';

const stillStanding = (names: string): string =>
  `${names} still on their feet, not fallen nor surrendered, whatever was told: go on with the fight. Only if it is over by words, or because one side leaves, call it again`;

const UP_AND_FIGHTING =
  ', on their feet and able to fight. If the recent turns told a fall, they were wrong: tell how they get up or show they were never beaten, and call attack, force_save or move_token now';

/** The same hand-over twice in a turn is the model resending it. */
const HANDS_OVER = new Set(['give_item', 'take_item', 'change_coins', 'give_homebrew']);
const ALREADY_DONE = 'this same call went well before in this turn: never send it again';

const NOBODY_ROLLS =
  'no character rolls in the turn of a creature: it strikes with attack and asks for saving throws with force_save';

/** Tools with a predictable effect, which the model may narrate before reading the answer. */
const FORESEEN = new Set<string | null>([
  'heal',
  'stabilize',
  'take_action',
  'take_item',
  END_TURN,
]);

/** Asking the model again would only write the narration twice. */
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

/** Nothing is authorised here: the caller has already decided this person may ask. */
export function playGmTurn<Tool extends { name: string }>(
  deps: GmTurnHandlerDeps<Tool>,
  context: GmTurnContext,
  scene: GmTurnScene,
): Promise<TurnReply> {
  const { combat } = context;
  const speakers = new Set(scene.speakerIds);
  let current = scene;
  let boardId = context.boardId;
  let changed = false;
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
  const isCharacter = async (tokenId: unknown): Promise<boolean> =>
    (await deps.combat.tokens(context.campaignId)).some(
      ({ id, characterId }) => id === tokenId && characterId !== null,
    );
  const movesUnasked = async ({ name, args }: ToolCall): Promise<boolean> => {
    const { wrote } = context;
    if (
      !context.endTurn ||
      !wrote ||
      name !== 'move_token' ||
      saidToMove(String(args.said), wrote)
    ) {
      return false;
    }
    return isCharacter(args.tokenId);
  };
  let castTried = false;
  const walksBlindly = async (call: ToolCall): Promise<boolean> => {
    const { wrote } = context;
    if (castTried || !context.endTurn || call.name !== 'move_token') return false;
    if (!wrote || !castsFromAside(wrote)) return false;
    castTried = true;
    return isCharacter(call.args.tokenId);
  };
  let actionTried = false;
  const walksUnderBlows = async (call: ToolCall): Promise<boolean> => {
    const { wrote } = context;
    if (actionTried || !context.endTurn || call.name !== 'move_token') return false;
    if (!wrote || !saysDisengage(wrote)) return false;
    actionTried = true;
    return isCharacter(call.args.tokenId);
  };
  let asksFirst = false;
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
  const { wrote = '' } = context;
  /** A question may well be answered with nothing done. */
  const wantsDeeds = wrote !== '' && !wrote.includes('?');
  const acts = context.endTurn !== undefined && wantsDeeds;
  let fallDoubted = false;
  const fallsWithLife = async ({ args }: ToolCall): Promise<boolean> => {
    if (fallDoubted || !context.combat) return false;
    if (args.conditionId !== 'unconscious' || args.on !== true) return false;
    const tokens = await deps.combat.tokens(context.campaignId);
    fallDoubted = tokens.some(({ id, hpCurrent }) => id === args.tokenId && (hpCurrent ?? 0) > 0);
    return fallDoubted;
  };
  let healingDoubted = false;
  let spellDoubted = false;
  const improvises = async (call: ToolCall): Promise<boolean> => {
    if (spellDoubted || !madeUp(call)) return false;
    spellDoubted = true;
    const tokens = await deps.combat.tokens(context.campaignId);
    return tokens.some(({ id, characterId }) => id === call.args.tokenId && characterId !== null);
  };
  let began = false;
  let rolled = false;
  const doubted = new Set<string>();
  const handed = new Set<string>();
  const attempt: ToolRunner = async (table, call) => {
    if (call.name === END_TURN) return endTurn(call);
    if (began && LOOSE_BLOWS.has(call.name)) return fail(call, 'combat_began', {}, WAITS_ITS_TURN);
    if (call.name === 'end_combat' && !endDoubted) {
      endDoubted = true;
      const left = await foesLeft();
      if (left !== '') return fail(call, 'foes_standing', {}, stillStanding(left));
    }
    if (call.name === 'cast_spell') castTried = true;
    if (call.name === 'take_action') actionTried = true;
    const sent = JSON.stringify([call.name, call.args]);
    if (handed.has(sent)) return fail(call, 'already_done', {}, ALREADY_DONE);
    if (await movesUnasked(call)) return fail(call, 'not_said_to_move', {}, NOT_SAID_TO_MOVE);
    if (await walksUnderBlows(call)) return fail(call, 'disengage_first', {}, DISENGAGE_FIRST);
    if (await walksBlindly(call)) return fail(call, 'cast_first', {}, CAST_FIRST);
    if (await strikesFallen(call)) return fail(call, 'target_fell', {}, SPARED);
    if (await fallsWithLife(call)) return fail(call, 'not_fallen', {}, NOT_FALLEN);
    if (await improvises(call)) return fail(call, 'maybe_a_spell', {}, MAYBE_A_SPELL);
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
    const result = await play({ ...table, boardId }, call);
    if (result.ok && CHANGES_SCENE.has(call.name)) changed = true;
    if (typeof result.data.boardId === 'string') boardId = result.data.boardId;
    if (ACTS.has(call.name)) refused = !result.ok;
    if (result.ok && HANDS_OVER.has(call.name)) handed.add(sent);
    if (call.name === 'cast_spell') spellDoubted = true;
    if (result.ok && call.name === 'cast_spell') {
      cast = !wasWhole(result);
      healingDoubted = true;
    }
    if (result.ok && RESOLVES.has(call.name)) cast = false;
    if (result.ok && call.name === 'start_combat') began = true;
    if (result.ok && ROLLS.has(call.name)) rolled = true;
    if (result.ok && call.name === 'reveal' && current.hiddenSpeakerIds?.includes(tokenId)) {
      speakers.add(tokenId);
    }
    const inSight = result.data.nowInSight;
    if (typeof inSight === 'string') {
      const seen = current.unseenSpeakerIds?.filter((id) => inSight.includes(id));
      seen?.forEach((id) => {
        speakers.add(id);
      });
    }
    if (result.data.maySpeak === true) {
      speakers.add(result.data.tokenId as string);
    }
    return result;
  };
  /** Whether the walk was the last thing done; null with none sent. */
  let walked: 'last' | 'before' | null = null;
  const run: ToolRunner = async (table, call) => {
    if (call.name === 'move_token') walked = 'last';
    else if (walked && (ACTS.has(call.name) || call.name === 'cast_spell')) walked = 'before';
    const result = await attempt(table, call);
    if (!result.ok && ASKS_FIRST.has(result.code)) asksFirst = true;
    return result;
  };
  const refresh = async () => {
    if (!changed) return null;
    changed = false;
    // An old scene is better than no answer.
    // Stryker disable next-line ArrowFunction: equivalent, null and undefined are both no scene
    const fresh = await context.reload?.(boardId).catch(() => null);
    if (!fresh) return null;
    current = fresh;
    for (const id of fresh.speakerIds) speakers.add(id);
    return fresh;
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
      refresh,
      earlier: context.earlier,
      stepKey: context.stepKey,
      onStep: context.onStep,
      maySayNothing: combat?.plays === true,
      ifIdle: async (allRefused, asks) => {
        if (asksFirst) return asks ? undefined : ASK_THEM;
        if (allRefused) return wantsDeeds ? ALL_REFUSED : undefined;
        if (acts) return saidToMove(wrote, wrote) ? WALK_THEM : ONLY_TOLD;
        return combat?.plays ? upInTurn() : undefined;
      },
      leftUndone: () =>
        acts &&
        !asksFirst &&
        (walked ? walked === 'before' && saysTwoWalks(wrote) : saidToMove(wrote, wrote))
          ? WALK_TOO
          : undefined,
      closes,
    },
  );
}

/** Nothing is shown or run; the model may retry once a refused narration. */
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

/** Anyone but a game master of the campaign, on its board, gets `not_found`. */
export function createGmTurnHandler<Tool extends { name: string }>(deps: GmTurnHandlerDeps<Tool>) {
  return async (userId: string, body: unknown): Promise<GmTurnReply> => {
    const request = parseGmBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if (!(await isGameMasterOfBoard(deps, userId, request.campaignId, request.boardId))) {
      return { ok: false, error: 'not_found' };
    }
    const reload = (boardId: string) => deps.scenes.load({ ...request, userId, boardId });
    const scene = await reload(request.boardId);
    if (!scene) return { ok: false, error: 'not_found' };
    if (scene.gmMode === 'humano') return { ok: false, error: 'human_gm' };
    const context = { ...request, userId, limits: deps.limits, reload };
    return scene.gmMode === 'copiloto'
      ? proposeGmTurn(deps, context, scene)
      : playGmTurn(deps, context, scene);
  };
}
