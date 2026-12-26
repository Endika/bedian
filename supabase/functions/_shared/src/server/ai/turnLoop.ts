// Generated from src/server/ai/turnLoop.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { costOf, type TokenUsage } from '../../domain/ai/CostLedger.ts';
import type {
  AiErrorCode,
  ContextBlock,
  GmTurnDeps,
  NarrationBlock,
  NarrationVerdict,
  RawToolCall,
  SpokeEvent,
  TurnRole,
} from './gmPorts.ts';
import type { ToolContext, ToolResult, ToolRunner } from './gmToolRunner.ts';
import { type ShapedBlocks, shapeBlocks, supersede } from './turnShape.ts';

type BudgetScope = 'daily' | 'monthly';

export type TurnStop = 'done' | 'max_steps' | 'time_budget' | AiErrorCode;

export type TurnError = 'invalid_request' | 'not_found' | AiErrorCode;

/** What the person is told of a tool call: `detail`, which is for the model, stays on the server. */
export type ToolReport =
  Extract<ToolResult, { ok: true }> | Omit<Extract<ToolResult, { ok: false }>, 'detail'>;

export const toolReport = (result: ToolResult): ToolReport => {
  // Stryker disable next-line ConditionalExpression: equivalent, a result that went well has no detail to strip
  if (result.ok) return result;
  const { detail: _detail, ...rest } = result;
  return rest;
};

export type TurnReply =
  | {
      ok: true;
      /** Every action of the turn is the AI's; a person at the game master's seat is a different mode. */
      actor: 'ia';
      steps: number;
      stop: TurnStop;
      blocks: NarrationBlock[];
      /** Whether the code refused the narration of any step: a turn with no blocks that did, did not choose to be silent. */
      refused?: true;
      spoke: SpokeEvent[];
      tools: ToolReport[];
    }
  | { ok: false; error: TurnError; scope?: BudgetScope };

/** What the loop shares between the game master and the companions: everything but who is asking. */
export type TurnLoopDeps<Tool extends { name: string }> = Pick<
  GmTurnDeps<Tool>,
  | 'gm'
  | 'tools'
  | 'spokeEvents'
  | 'validateToolCall'
  | 'reserver'
  | 'clock'
  | 'budget'
  | 'limits'
  | 'prices'
  | 'log'
>;

/** One turn to play, once the caller is known to be allowed to ask for it. */
export type TurnPlay = ToolContext & {
  /** Who plays: the role the calls are recorded under in the ledger, and how strictly the model's text is read. */
  role: TurnRole;
  blocks: readonly ContextBlock[];
  validateNarration(raw: unknown): NarrationVerdict;
  run: ToolRunner;
  /** The names of the tokens of the scene by id, to tell the model who its calls were about. */
  names?: Readonly<Record<string, string>> | undefined;
  /** What the table read lately, to drop a narration that only says it again. */
  earlier?: readonly string[] | undefined;
  /**
   * For a turn that only proposes: the first step whose narration is accepted ends the turn, calls
   * or not, and a step whose narration is refused is thrown away whole, its calls too, so that
   * nothing of it is validated, run or kept.
   */
  endsAtAcceptedNarration?: boolean;
  /** Whether nobody waits for an answer, as in the turn of a creature: then what did not happen is never told. */
  maySayNothing?: boolean;
  /** What to say, once, to a turn that did nothing at all; nothing to let it be. */
  ifIdle?(): Promise<string | undefined>;
  /** Whether what came of the calls of a step leaves nothing to tell that its narration did not know: the step ends the turn. */
  closes?(results: readonly ToolResult[]): boolean;
  /** Names the step: the keys of what its calls roll and write come from it and from the place of each call. */
  stepKey?: string | undefined;
};

const FEEDBACK_HEADER =
  'What happened to your calls so far in this turn. Fix every error and go on, or answer without tool calls when the scene is done.';

/** What a spell does to somebody: sent with one that was refused, it has nothing to come from. */
const OF_A_SPELL = new Set(['heal', 'force_save', 'apply_damage', 'set_condition']);
const SPELL_REFUSED =
  'the spell sent before it in this answer was refused, so it does nothing: send it again only if it comes from something else';

const TARGET_FELL =
  'your target fell to the blow before this one: choose again, as the mode of the table says';
const TOLD_ALREADY =
  '- narration refused: the table has read that already. Look at the scene again and tell what comes of what the player has just said, with the calls it needs.';
const DISCARDED_CALLS =
  '- the tool calls of this step were not taken: send them again if you still want them';

const CALLS_STAND =
  '- the calls of this step that went well are done: send the narration again, and none of those calls';

/** Who a call was about: the model no longer sees what it called, and what came of it says nothing of whom. */
const whoOf = (call: RawToolCall, names: Readonly<Record<string, string>>): string => {
  const told = Object.entries(call.arguments ?? {}).flatMap(([field, value]) => {
    const known = [value].flat().filter((id) => Object.hasOwn(names, id));
    return known.length === 0
      ? []
      : [`${field} is ${known.map((id) => JSON.stringify(names[id])).join(' and ')}`];
  });
  return told.length === 0 ? '' : ` (${told.join(', ')})`;
};

const describe = (result: ToolResult, who: string): string => {
  const name = `${result.name ?? 'unknown tool'}${who}`;
  const data = JSON.stringify(result.data);
  if (result.ok) return `- ${result.id} ${name}: ok ${data}`;
  return `- ${result.id} ${name}: error ${result.code} ${data}${result.detail === undefined ? '' : ` (${result.detail})`}`;
};

/** The context of the next step: the one of the turn and, once something was called or refused, what came of it. */
const contextWith = (
  blocks: readonly ContextBlock[],
  feedback: readonly string[],
): ContextBlock[] =>
  feedback.length === 0
    ? [...blocks]
    : [
        ...blocks,
        { kind: 'turns', content: [FEEDBACK_HEADER, ...feedback].join('\n'), cacheable: false },
      ];

/** Settles what was booked for a model call with what it really cost; a failure only leaves the estimate booked. */
async function settle<Tool extends { name: string }>(
  { reserver, prices, log }: TurnLoopDeps<Tool>,
  { userId, campaignId, role }: TurnPlay,
  reservationId: string,
  { model, ...tokens }: TokenUsage & { model: string },
  durationMs: number,
): Promise<void> {
  const cost = costOf(tokens, model, prices);
  if (!cost.ok) return log(`ledger_${cost.error}`);
  const settled = await reserver.settle(reservationId, {
    userId,
    campaignId,
    role,
    model,
    ...tokens,
    costMicrousd: cost.microusd,
    durationMs,
  });
  if (!settled.ok) log(`ledger_${settled.error}`);
}

/** Validates and runs the calls of one step, one after another; those over the most a step may make are refused. */
async function runCalls<Tool extends { name: string }>(
  { limits, tools, validateToolCall }: TurnLoopDeps<Tool>,
  { userId, campaignId, boardId, stepKey, run }: TurnPlay,
  calls: readonly RawToolCall[],
  step: number,
): Promise<ToolResult[]> {
  const refused = (id: string, code: string, detail: string): ToolResult => ({
    id,
    name: null,
    ok: false,
    code,
    data: {},
    detail,
  });
  const results: ToolResult[] = [];
  const felled = new Set<unknown>();
  let fizzled = false;
  for (const [index, raw] of calls.entries()) {
    if (index >= limits.maxCallsPerStep) {
      const detail = `at most ${limits.maxCallsPerStep} tool calls per answer`;
      results.push(refused(raw.id, 'too_many_calls', detail));
      continue;
    }
    const verdict = validateToolCall(raw, tools);
    const callKey = stepKey === undefined ? undefined : `${stepKey}:${step}:${index}`;
    if (!verdict.ok) {
      results.push(refused(verdict.callId, 'invalid_call', verdict.error));
      continue;
    }
    const { name, args } = verdict.call;
    // These blows were chosen together, before anybody knew that the first would be enough.
    if (felled.has(args.targetId)) {
      results.push(refused(raw.id, 'target_fell', TARGET_FELL));
      continue;
    }
    if (fizzled && OF_A_SPELL.has(name)) {
      results.push(refused(raw.id, 'spell_refused', SPELL_REFUSED));
      continue;
    }
    const result = await run({ userId, campaignId, boardId, callKey }, verdict.call);
    // A cantrip is refused for needing no call, and it is cast all the same.
    if (name === 'cast_spell') fizzled = !result.ok && result.code !== 'no_slot_needed';
    if (name === 'attack' && result.data.fell !== undefined) felled.add(args.targetId);
    results.push(result);
  }
  return results;
}

/**
 * The loop of a turn of the AI, whoever plays it. Before each model call its estimate is booked
 * against the spend caps, and after it the booking is settled with what the call really cost. Each answer is checked by the code: narration that does not fit
 * is refused, and every tool call is validated and then run. Whatever is wrong goes back to the model
 * in the next step, which is bounded by the number of steps and by the time. Effects are saved as
 * they happen, so a turn that stops early still answers with what was done.
 */
export async function playTurn<Tool extends { name: string }>(
  deps: TurnLoopDeps<Tool>,
  play: TurnPlay,
): Promise<TurnReply> {
  const { limits } = deps;
  const { userId, campaignId } = play;
  // Stryker disable next-line ArrayDeclaration: equivalent, a one-word line is never judged a repeat, so what the default holds changes nothing
  const earlier = play.earlier ?? [];
  const now = () => deps.clock.now().getTime();
  let blocks: NarrationBlock[] = [];
  const tools: ToolResult[] = [];
  const feedback: string[] = [];
  let refused = false;
  let askedAgain = false;
  /** What was told of calls that were all refused: it did not happen, so it is only better than leaving a player without an answer. */
  let undone: readonly NarrationBlock[] = [];
  const startedAt = now();
  let steps = 0;

  /** Whether all that a game master has to say was told already, in a turn that did nothing either. */
  const isSilent = (shaped: ShapedBlocks): boolean =>
    play.role === 'gm' && tools.length === 0 && shaped.repeated > 0 && shaped.blocks.length === 0;

  /** Reads what is told. The model is asked once to put it right; from then on what is wrong is left out and the rest stands, for the table waits. */
  const read = (raw: unknown): NarrationVerdict => {
    const verdict = play.validateNarration(raw);
    if (!refused || !Array.isArray(raw)) return verdict;
    const sound = raw.filter((block) => play.validateNarration([block]).ok);
    return sound.length === 0 ? verdict : play.validateNarration(sound);
  };

  const finish = (stop: TurnStop): TurnReply => {
    const told = blocks.length > 0 || play.maySayNothing ? blocks : undone;
    const shaped = shapeBlocks(play.role, told, earlier);
    // A table that is answered with an old line is better off than one that is not answered.
    const heard = isSilent(shaped) ? told.slice(-1) : shaped.blocks;
    if (shaped.repeated > 0) deps.log('narration_repeat_dropped');
    if (shaped.surplus > 0) deps.log('narration_surplus_dropped');
    return {
      ok: true,
      actor: 'ia',
      steps,
      stop,
      blocks: heard,
      ...(refused ? { refused: true } : {}),
      spoke: deps.spokeEvents(heard),
      tools: tools.map(toolReport),
    };
  };

  const halt = (stop: AiErrorCode, scope?: BudgetScope): TurnReply => {
    if (steps > 0) return finish(stop);
    return scope === undefined ? { ok: false, error: stop } : { ok: false, error: stop, scope };
  };

  while (steps < limits.maxSteps) {
    if (steps > 0 && now() - startedAt >= limits.timeBudgetMs) return finish('time_budget');
    const reserved = await deps.reserver.reserve({
      userId,
      campaignId,
      estimateMicrousd: limits.estimateMicrousd,
      limits: deps.budget,
    });
    if (!reserved.ok) {
      return reserved.error === 'out_of_budget'
        ? halt('out_of_budget', reserved.scope)
        : halt('unavailable');
    }

    const calledAt = now();
    const answer = await deps.gm.takeTurn({
      role: play.role,
      context: contextWith(play.blocks, feedback),
      tools: deps.tools,
    });
    if (!answer.ok) return halt(answer.error);
    steps += 1;
    const { turn } = answer;
    await settle(deps, play, reserved.id, turn.usage, now() - calledAt);

    if (turn.read !== undefined) deps.log(`narration_read: ${turn.read}`);
    feedback.push(`Step ${steps}:`);
    const proposed = play.endsAtAcceptedNarration ? read(turn.narration) : null;
    const results =
      // Stryker disable next-line ArrayDeclaration: equivalent, a refused proposal is dropped before its results are read
      proposed === null || proposed.ok ? await runCalls(deps, play, turn.toolCalls, steps) : [];
    // A turn that acts is read once its calls have run: one of them may have brought in whoever speaks.
    const narration = proposed ?? read(turn.narration);
    if (narration.ok) {
      if (results.length === 0 || results.some(({ ok }) => ok)) {
        blocks = supersede(blocks, narration.blocks, earlier);
      } else {
        undone = narration.blocks;
      }
    } else {
      refused = true;
      deps.log(`narration_refused: ${narration.error}`);
      feedback.push(`- narration refused: ${narration.error}`);
      if (play.endsAtAcceptedNarration) {
        feedback.push(DISCARDED_CALLS);
        continue;
      }
      if (results.some(({ ok }) => ok)) feedback.push(CALLS_STAND);
    }
    tools.push(...results);
    feedback.push(
      ...results.map((result, index) =>
        describe(result, whoOf(turn.toolCalls[index] as RawToolCall, play.names ?? {})),
      ),
    );
    const idle = !askedAgain && tools.length === 0 ? await play.ifIdle?.() : undefined;
    if (idle) {
      askedAgain = true;
      feedback.push(`- nothing was done: ${idle}`);
      continue;
    }
    if (!askedAgain && isSilent(shapeBlocks(play.role, blocks, earlier))) {
      askedAgain = true;
      feedback.push(TOLD_ALREADY);
      continue;
    }
    if (narration.ok && (results.length === 0 || play.endsAtAcceptedNarration)) {
      return finish('done');
    }
    if (narration.ok && narration.blocks.length > 0 && play.closes?.(results)) {
      return finish('done');
    }
  }
  return finish('max_steps');
}
