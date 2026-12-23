import { describe, expect, test } from 'vitest';
import type { GameMasterRequest } from '../../../src/application/ai/GameMasterAI';
import { GM_TOOLS } from '../../../src/application/ai/gmTools';
import { validateNarration } from '../../../src/application/ai/narration';
import { createScriptedGameMaster } from '../../../src/infrastructure/ai/scriptedGameMaster';

const request = (content = 'scene'): GameMasterRequest => ({
  role: 'gm',
  context: [{ kind: 'scene', content, cacheable: false }],
  tools: GM_TOOLS,
});

const USAGE = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: 'scripted',
};

describe('the scripted game master', () => {
  test('answers the steps in order with zero usage', async () => {
    const calls = [{ id: 'c1', name: 'move_token', arguments: { tokenId: 't', x: 1, y: 2 } }];
    const master = createScriptedGameMaster([
      { narration: [{ kind: 'narration', text: 'one' }], toolCalls: calls },
      { narration: [{ kind: 'narration', text: 'two' }] },
    ]);
    expect(await master.takeTurn(request())).toStrictEqual({
      ok: true,
      turn: { narration: [{ kind: 'narration', text: 'one' }], toolCalls: calls, usage: USAGE },
    });
    expect(await master.takeTurn(request())).toStrictEqual({
      ok: true,
      turn: { narration: [{ kind: 'narration', text: 'two' }], toolCalls: [], usage: USAGE },
    });
  });

  test('a step with nothing in it is an empty turn', async () => {
    const master = createScriptedGameMaster([{}]);
    expect(await master.takeTurn(request())).toStrictEqual({
      ok: true,
      turn: { narration: [], toolCalls: [], usage: USAGE },
    });
  });

  test('a step may carry an error code, and the script goes on after it', async () => {
    const master = createScriptedGameMaster([{ error: 'timeout' }, { error: 'out_of_budget' }, {}]);
    expect(await master.takeTurn(request())).toStrictEqual({ ok: false, error: 'timeout' });
    expect(await master.takeTurn(request())).toStrictEqual({ ok: false, error: 'out_of_budget' });
    expect((await master.takeTurn(request())).ok).toBe(true);
  });

  test('after the script it closes every turn the same way, with no tools', async () => {
    const master = createScriptedGameMaster([]);
    const closing = {
      ok: true,
      turn: {
        narration: [{ kind: 'narration', text: 'The scene falls quiet.' }],
        toolCalls: [],
        usage: USAGE,
      },
    };
    expect(await master.takeTurn(request())).toStrictEqual(closing);
    expect(await master.takeTurn(request())).toStrictEqual(closing);
    expect(validateNarration(closing.turn.narration, []).ok).toBe(true);
  });
});
