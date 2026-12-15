import { expect, test } from 'vitest';
import { createUnavailableTextModel } from '../../../src/infrastructure/ai/unavailableTextModel';

test('is unavailable on every call and logs the reason each time', async () => {
  const logs: string[] = [];
  const model = createUnavailableTextModel((code) => logs.push(code), 'bedrock not configured');
  expect(await model.complete({ system: 's', user: 'u' })).toStrictEqual({
    ok: false,
    error: 'unavailable',
  });
  await model.complete({ system: 's', user: 'u' });
  expect(logs).toStrictEqual(['bedrock not configured', 'bedrock not configured']);
});
