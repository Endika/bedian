import { describe, expect, test } from 'vitest';
import { MAX_COMBATANTS, parseStartBody } from '../../../src/server/combat/combatBody';
import { slipsThrough } from '../slipsThrough';

const sent = (n: number) => `A0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const id = (n: number) => sent(n).toLowerCase();
const many = (count: number) => Array.from({ length: count }, (_, n) => id(n));
const attempt = { campaignId: sent(1), requestKey: sent(2) };
const read = { campaignId: id(1), requestKey: id(2) };

describe('the bodies of a combat', () => {
  test('a start names who fights, each once, and which of them are surprised', () => {
    const start = { ...attempt, tokenIds: [sent(3)] };
    expect(parseStartBody({ ...start, order: [] })).toStrictEqual({
      ...read,
      tokenIds: [id(3)],
      surprised: [],
    });
    expect(
      parseStartBody({ ...start, tokenIds: [sent(3), sent(4)], surprised: [sent(4)] }),
    ).toStrictEqual({ ...read, tokenIds: [id(3), id(4)], surprised: [id(4)] });
    const all = many(MAX_COMBATANTS);
    expect(parseStartBody({ ...start, tokenIds: all, surprised: all })).not.toBeNull();
    expect(
      slipsThrough(parseStartBody, start, {
        campaignId: ['x'],
        requestKey: ['x', undefined],
        tokenIds: [[], many(MAX_COMBATANTS + 1), [sent(3), id(3)], ['x']],
        surprised: [[sent(4)], [sent(3), id(3)], null],
      }),
    ).toStrictEqual([]);
  });
});
