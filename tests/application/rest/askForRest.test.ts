import { describe, expect, test } from 'vitest';
import { mayAskForRest } from '../../../src/application/rest/askForRest';

describe('who may ask for a rest in the chat', () => {
  test.each([
    ['ia', true],
    ['copiloto', true],
    ['humano', false],
    [null, false],
  ] as const)('a table whose master is %s: %s', (gmMode, may) => {
    expect(mayAskForRest({ quick: false, gmMode })).toBe(may);
  });

  test('nobody at the quick game, which has no days', () => {
    expect(mayAskForRest({ quick: true, gmMode: 'ia' })).toBe(false);
  });
});
