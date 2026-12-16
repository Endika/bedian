import { describe, expect, test } from 'vitest';
import { createUnavailableGameMaster } from '../../../src/infrastructure/ai/unavailableGameMaster';

describe('the unavailable game master', () => {
  test('answers unavailable and logs the reason once per turn', async () => {
    const logs: string[] = [];
    const master = createUnavailableGameMaster((code) => logs.push(code), 'bedrock not configured');
    expect(await master.takeTurn({ role: 'gm', context: [], tools: [] })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(logs).toStrictEqual(['bedrock not configured']);
    await master.takeTurn({ role: 'gm', context: [], tools: [] });
    expect(logs).toStrictEqual(['bedrock not configured', 'bedrock not configured']);
  });
});
