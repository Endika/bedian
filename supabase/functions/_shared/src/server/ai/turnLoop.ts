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
import { doingAfter, type GmProgress } from './gmProgress.ts';
import type { ToolContext, ToolResult, ToolRunner } from './toolResult.ts';
import { type ShapedBlocks, shapeBlocks, supersede } from './turnShape.ts';

type BudgetScope = 'daily' | 'monthly';

export type TurnStop = 'done' | 'max_steps' | 'time_budget' | AiErrorCode;

export type TurnError = 'invalid_request' | 'not_found' | AiErrorCode;

/** `detail` is for the model only and stays on the server. */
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
      /** Only the AI plays through here; a person as game master is another mode. */
      actor: 'ia';
      steps: number;
      stop: TurnStop;
      blocks: NarrationBlock[];
      /** A turn with no blocks that was refused did not choose to be silent. */
      refused?: true;
      spoke: SpokeEvent[];
      tools: ToolReport[];
    }
  | { ok: false; error: TurnError; scope?: BudgetScope };

/** Everything but who is asking. */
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

export type TurnPlay = ToolContext & {
  /** The role the ledger records, which also sets how strictly the model's text is read. */
  role: TurnRole;
  blocks: readonly ContextBlock[];
  validateNarration(raw: unknown): NarrationVerdict;
  run: ToolRunner;
  /** By token id. */
  names?: Readonly<Record<string, string>> | undefined;
  /** Read before each step; null while the scene is as it was. */
  refresh?(): Promise<Pick<TurnPlay, 'blocks' | 'names'> | null>;
  /** A narration that only repeats one of these is dropped. */
  earlier?: readonly string[] | undefined;
  /** Propose-only: the first accepted narration ends the turn; refused steps are dropped. */
  endsAtAcceptedNarration?: boolean;
  /** When nobody waits for an answer (a creature's turn), what did not happen is never told. */
  maySayNothing?: boolean;
  /** Said once to a turn that did nothing, or had it all `refused`; undefined lets it be. */
  ifIdle?(refused: boolean, asks: boolean): Promise<string | undefined>;
  /** Said once to a turn that did only part of what was asked. */
  leftUndone?(): string | undefined;
  /** True ends the turn: the results hold nothing the narration did not know. */
  closes?(results: readonly ToolResult[]): boolean;
  /** Told before each step; it never stops the turn. */
  onStep?: ((progress: GmProgress) => Promise<void>) | undefined;
  /** The keys of what its calls roll and write come from it and each call's place. */
  stepKey?: string | undefined;
};

const FEEDBACK_HEADER =
  'What happened to your calls so far in this turn. Fix every error and go on, or answer without tool calls when the scene is done.';

/** Effects of a spell: sent along with a refused one, they have nothing to come from. */
const OF_A_SPELL = new Set(['heal', 'force_save', 'apply_damage', 'set_condition']);
const SPELL_REFUSED =
  'the spell sent before it in this answer was refused, so it does nothing: send it again only if it comes from something else';

const TARGET_FELL =
  'your target fell to the blow before this one: choose again, as the mode of the table says';
const TOLD_ALREADY =
  '- narration refused: the table has read that already. Look at the scene again and tell what comes of what the player has just said, with the calls it needs.';
const NOTHING_TOLD =
  '- nothing was told: the table does not know what came of it. Tell it now, with no more calls.';
const DISCARDED_CALLS =
  '- the tool calls of this step were not taken: send them again if you still want them';

const CALLS_STAND =
  '- the calls of this step that went well are done: send the narration again, and none of those calls';

/** The model no longer sees its own calls, and the results do not say whom they were about. */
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

/** A failure only leaves the estimate booked. */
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

/** Calls run one after another; those over the step's maximum are refused. */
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
    // These blows were chosen together, before anyone knew the first would be enough.
    if (felled.has(args.targetId)) {
      results.push(refused(raw.id, 'target_fell', TARGET_FELL));
      continue;
    }
    if (fizzled && OF_A_SPELL.has(name)) {
      results.push(refused(raw.id, 'spell_refused', SPELL_REFUSED));
      continue;
    }
    const result = await run({ userId, campaignId, boardId, callKey }, verdict.call);
    // A cantrip is refused for needing no slot, yet it is cast all the same.
    if (name === 'cast_spell') fizzled = !result.ok && result.code !== 'no_slot_needed';
    if (name === 'attack' && result.data.fell !== undefined) felled.add(args.targetId);
    results.push(result);
  }
  return results;
}

/** Estimates are booked before each call; effects are saved as they happen. */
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
  let askedToTell = false;
  /** What did not happen is told only when the player would otherwise get no answer. */
  let undone: readonly NarrationBlock[] = [];
  const startedAt = now();
  let steps = 0;
  let scene: Pick<TurnPlay, 'blocks' | 'names'> = play;
  let sent: readonly RawToolCall[] | null = null;

  /** All the GM had to say was already told, and the turn did nothing. */
  const isSilent = (shaped: ShapedBlocks): boolean =>
    play.role === 'gm' && tools.length === 0 && shaped.repeated > 0 && shaped.blocks.length === 0;

  /** After one request to fix it, the wrong parts are dropped, for the table waits. */
  const read = (raw: unknown): NarrationVerdict => {
    const verdict = play.validateNarration(raw);
    if (!refused || !Array.isArray(raw)) return verdict;
    const sound = raw.filter((block) => play.validateNarration([block]).ok);
    return sound.length === 0 ? verdict : play.validateNarration(sound);
  };

  const owesAnswer = (): boolean =>
    blocks.length === 0 && !play.maySayNothing && !play.endsAtAcceptedNarration;

  const finish = (stop: TurnStop): TurnReply => {
    const told = blocks.length > 0 || play.maySayNothing ? blocks : undone;
    const shaped = shapeBlocks(play.role, told, earlier);
    // An old line is better than no answer.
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

    scene = (await play.refresh?.()) ?? scene;
    const isLast = steps > 0 && steps === limits.maxSteps - 1;
    const mustTell = (isLast || askedToTell) && owesAnswer();
    await play.onStep?.({
      doing: mustTell ? 'telling' : doingAfter(sent),
      step: steps + 1,
      maxSteps: limits.maxSteps,
    });
    const calledAt = now();
    const answer = await deps.gm.takeTurn({
      role: play.role,
      context: contextWith(scene.blocks, feedback),
      tools: deps.tools,
      ...(mustTell ? { mustTell } : {}),
    });
    if (!answer.ok) return halt(answer.error);
    steps += 1;
    const { turn } = answer;
    sent = turn.toolCalls;
    await settle(deps, play, reserved.id, turn.usage, now() - calledAt);

    if (turn.read !== undefined) deps.log(`narration_read: ${turn.read}`);
    feedback.push(`Step ${steps}:`);
    const proposed = play.endsAtAcceptedNarration ? read(turn.narration) : null;
    const results =
      // Stryker disable next-line ArrayDeclaration: equivalent, a refused proposal is dropped before its results are read
      proposed === null || proposed.ok ? await runCalls(deps, play, turn.toolCalls, steps) : [];
    // Read after the calls run, as one may have brought in the speaker.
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
        describe(result, whoOf(turn.toolCalls[index] as RawToolCall, scene.names ?? {})),
      ),
    );
    const isIdle = results.length === 0 && !tools.some(({ ok }) => ok);
    const asks = narration.ok && narration.blocks.some(({ text }) => text.includes('?'));
    const idle = !askedAgain && isIdle ? await play.ifIdle?.(tools.length > 0, asks) : undefined;
    if (idle) {
      askedAgain = true;
      feedback.push(`- nothing was done: ${idle}`);
      continue;
    }
    const undoneYet = !askedAgain && results.length === 0 ? play.leftUndone?.() : undefined;
    if (undoneYet) {
      askedAgain = true;
      feedback.push(`- not all was done: ${undoneYet}`);
      continue;
    }
    if (!askedAgain && isSilent(shapeBlocks(play.role, blocks, earlier))) {
      askedAgain = true;
      feedback.push(TOLD_ALREADY);
      continue;
    }
    if (narration.ok && (results.length === 0 || play.endsAtAcceptedNarration)) {
      if (!askedToTell && owesAnswer() && tools.some(({ ok }) => ok)) {
        askedToTell = true;
        feedback.push(NOTHING_TOLD);
        continue;
      }
      return finish('done');
    }
    if (narration.ok && narration.blocks.length > 0 && play.closes?.(results)) {
      return finish('done');
    }
  }
  return finish('max_steps');
}
