import { describe, expect, test } from 'vitest';
import { menuReducer } from '../../../../src/application/board/table/menuState';

describe('the menu of a token', () => {
  test('opens at its first step', () => {
    expect(menuReducer(null, { type: 'open', tokenId: 't1' })).toStrictEqual({
      tokenId: 't1',
      step: 'root',
    });
    expect(
      menuReducer({ tokenId: 't1', step: 'side' }, { type: 'open', tokenId: 't2' }),
    ).toStrictEqual({
      tokenId: 't2',
      step: 'root',
    });
  });

  test('goes on to a step, keeping the token', () => {
    expect(
      menuReducer({ tokenId: 't1', step: 'root' }, { type: 'go', step: 'rename' }),
    ).toStrictEqual({
      tokenId: 't1',
      step: 'rename',
    });
    expect(
      menuReducer({ tokenId: 't1', step: 'side' }, { type: 'go', step: { leave: 'foe' } }),
    ).toStrictEqual({ tokenId: 't1', step: { leave: 'foe' } });
  });

  test('goes nowhere when it is closed', () => {
    expect(menuReducer(null, { type: 'go', step: 'rename' })).toBeNull();
  });

  test('goes back from any step to the first', () => {
    for (const step of ['side', 'owner', 'rename', { leave: 'foe' }] as const) {
      expect(menuReducer({ tokenId: 't1', step }, { type: 'back' })).toStrictEqual({
        tokenId: 't1',
        step: 'root',
      });
    }
  });

  test('closes on going back from the first step, and when asked', () => {
    expect(menuReducer({ tokenId: 't1', step: 'root' }, { type: 'back' })).toBeNull();
    expect(menuReducer(null, { type: 'back' })).toBeNull();
    expect(menuReducer({ tokenId: 't1', step: 'side' }, { type: 'close' })).toBeNull();
  });
});
