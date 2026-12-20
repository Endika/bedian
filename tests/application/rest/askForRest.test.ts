import { describe, expect, test } from 'vitest';
import { mayAskForRest } from '../../../src/application/rest/askForRest';
import { askMessage } from '../../../src/application/rest/restTexts';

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

test('what the chat shows says the kind of rest that was asked for', () => {
  expect(askMessage('long')).toBe('propone un descanso largo');
  expect(askMessage('short')).toBe('propone un descanso corto');
});
