import { describe, expect, test } from 'vitest';
import type {
  GameMasterAI,
  GameMasterRequest,
  GameMasterResult,
} from '../../../src/application/ai/GameMasterAI';
import { validateNarration } from '../../../src/application/ai/narration';
import type { GmTool } from '../../../src/application/ai/toolSpec';
import { createBedrockGameMaster } from '../../../src/infrastructure/ai/bedrockGameMaster';
import { createClaudeCodeGameMaster } from '../../../src/infrastructure/ai/claudeCodeGameMaster';
import { createOllamaGameMaster } from '../../../src/infrastructure/ai/ollamaGameMaster';

/** What a model does, whoever serves it: tells and acts in its own way, or only talks. */
type Said =
  | { tells?: unknown[]; acts?: { id: unknown; name: string; arguments: unknown }[] }
  | { talks: string };

type Provider = {
  /** `answer` is null when the provider is down. */
  serve(answer: Said | null, sent?: (body: string) => void): GameMasterAI;
  /** Whether what was sent leaves the model nothing to do but tell. */
  onlyTells(sent: string): boolean;
};

const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

const bedrock: Provider = {
  serve: (answer, sent) =>
    createBedrockGameMaster(
      {
        region: 'eu-west-1',
        accessKeyId: 'a',
        secretAccessKey: 's',
        modelId: 'arn:aws:bedrock:eu-west-1:1:application-inference-profile/x',
        model: 'm',
        maxOutputTokens: 9,
        timeoutMs: 5000,
      },
      async (_url, { body }) => {
        sent?.(body);
        if (answer === null) return json({}, 500);
        const use = (toolUseId: unknown, name: string, input: unknown) => ({
          toolUse: { toolUseId, name, input },
        });
        const content =
          'talks' in answer
            ? [{ text: answer.talks }]
            : [
                ...(answer.acts ?? []).map((act) => use(act.id, act.name, act.arguments)),
                ...(answer.tells ? [use('t', 'tell_the_table', { blocks: answer.tells })] : []),
              ];
        return json({
          output: { message: { content } },
          usage: { inputTokens: 1, outputTokens: 1 },
        });
      },
      () => new Date(0),
    ),
  onlyTells: (sent) => JSON.parse(sent).toolConfig.toolChoice.tool?.name === 'tell_the_table',
};

/** For those that answer with one object. */
const objectOf = (said: Said): string =>
  'talks' in said
    ? said.talks
    : JSON.stringify({ narration: said.tells ?? [], toolCalls: said.acts ?? [] });

const allowsNoCall = (schema: { properties: { toolCalls: { maxItems?: number } } }) =>
  schema.properties.toolCalls.maxItems === 0;

const claudeCode: Provider = {
  serve: (answer, sent) =>
    createClaudeCodeGameMaster(async (args) => {
      sent?.(args.at(-1) as string);
      return {
        exitCode: answer === null ? 1 : 0,
        stdout: JSON.stringify({ result: answer && objectOf(answer) }),
        timedOut: false,
      };
    }),
  onlyTells: (sent) => allowsNoCall(JSON.parse(sent)),
};

const ollama: Provider = {
  serve: (answer, sent) =>
    createOllamaGameMaster(
      async (_url, { body }) => {
        sent?.(body);
        return answer === null ? json({}, 500) : json({ message: { content: objectOf(answer) } });
      },
      {
        model: 'm',
        url: 'http://127.0.0.1:1',
        maxOutputTokens: 9,
        contextTokens: 9,
        timeoutMs: 5000,
      },
    ),
  onlyTells: (sent) => allowsNoCall(JSON.parse(sent).format),
};

const end: GmTool = { name: 'end', description: 'End it', args: {} };
const LINE = { kind: 'narration', text: 'La puerta cede.' };
const ACT = { id: 'a', name: 'end', arguments: {} };

const asked = (over: Partial<GameMasterRequest> = {}): GameMasterRequest => ({
  role: 'gm',
  context: [{ kind: 'scene', content: 'S', cacheable: false }],
  tools: [end],
  ...over,
});

/** What the table would hear, or that it is refused and asked for again. */
function outcome(result: GameMasterResult) {
  if (!result.ok) return result.error;
  const heard = validateNarration(result.turn.narration, []);
  return {
    hears: heard.ok ? heard.blocks : 'refused',
    acts: result.turn.toolCalls,
  };
}

describe.each([
  ['Bedrock', bedrock],
  ['Claude Code', claudeCode],
  ['Ollama', ollama],
])('a game master served by %s', (_, provider) => {
  const turn = async (said: Said | null, over: Partial<GameMasterRequest> = {}) =>
    outcome(await provider.serve(said).takeTurn(asked(over)));

  test('tells and acts in one answer, or does only one of them', async () => {
    expect(await turn({ tells: [LINE], acts: [ACT] })).toStrictEqual({
      hears: [LINE],
      acts: [ACT],
    });
    expect(await turn({ tells: [LINE] })).toStrictEqual({ hears: [LINE], acts: [] });
    expect(await turn({ acts: [ACT] })).toStrictEqual({ hears: [], acts: [ACT] });
  });

  test('is refused, and may be asked again, when it only talks or its list is cut off', async () => {
    for (const talks of [
      'The count is hidden. Érase una vez',
      '[{"kind":"narration","text":"La pu',
    ]) {
      expect(await turn({ talks })).toStrictEqual({ hears: 'refused', acts: [] });
    }
  });

  test('is heard when it sends the bare list', async () => {
    expect(await turn({ talks: JSON.stringify([LINE]) })).toStrictEqual({
      hears: [LINE],
      acts: [],
    });
  });

  test('is heard when a companion only talks, but not half a list of its', async () => {
    const role = 'companion';
    expect(await turn({ talks: LINE.text }, { role })).toStrictEqual({ hears: [LINE], acts: [] });
    expect(await turn({ talks: '[{"kind":"narration","text":"La pu' }, { role })).toStrictEqual({
      hears: 'refused',
      acts: [],
    });
  });

  test('does nothing of an answer with a broken act', async () => {
    expect(await turn({ tells: [LINE], acts: [{ ...ACT, id: 1 }] })).toBe('invalid_reply');
  });

  test('is unavailable when its provider is down', async () => {
    expect(await turn(null)).toBe('unavailable');
  });

  test('is left nothing to do but tell when it must, and only then', async () => {
    const sent: string[] = [];
    const master = provider.serve({ tells: [LINE] }, (body) => sent.push(body));
    await master.takeTurn(asked({ mustTell: true }));
    await master.takeTurn(asked());
    expect(sent.map(provider.onlyTells)).toStrictEqual([true, false]);
  });
});
