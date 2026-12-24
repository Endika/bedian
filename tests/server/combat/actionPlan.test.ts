import { describe, expect, test } from 'vitest';
import { bodyOf, fight, ok, refused } from './fight';
import { ANA, ARIA } from './world';

const stand = (w: Awaited<ReturnType<typeof fight>>) =>
  w.act(ANA, { kind: 'action', action: 'stand' });

describe('standing up', () => {
  test('takes the movement it costs, to the last foot of it', async () => {
    const w = await fight();
    w.token(ARIA).conditions = ['prone'];
    w.row(ARIA).movedFeet = 15;
    ok(await stand(w));
    expect(w.row(ARIA).movedFeet).toBe(30);
    w.token(ARIA).conditions = ['prone'];
    expect(await stand(w)).toStrictEqual(refused('nothing_left'));
  });

  test('takes off the prone condition alone', async () => {
    const w = await fight();
    w.token(ARIA).conditions = ['prone', 'poisoned'];
    ok(await stand(w));
    expect(w.token(ARIA).conditions).toStrictEqual(['poisoned']);
  });
});

describe('what an action writes', () => {
  test('is the creature that took it and no sheet, nobody having done it to it', async () => {
    for (const action of ['stand', 'dodge']) {
      const w = await fight();
      w.token(ARIA).conditions = ['prone'];
      const real = w.combats.apply;
      const sheets: unknown[] = [];
      w.combats.apply = async (input) => {
        sheets.push(input.sheets);
        return real(input);
      };
      ok(await w.act(ANA, { kind: 'action', action }));
      expect(sheets).toStrictEqual([[]]);
      const [line, ...rest] = w.lines();
      expect(rest).toHaveLength(0);
      expect(line).toMatchObject({ visibility: 'all', body: { who: { token_id: ARIA } } });
      expect(bodyOf(line as never)).not.toHaveProperty('by');
    }
  });
});

describe('an action the rules of the table do not name', () => {
  test('takes the action and nothing else, and says only that the creature acts', async () => {
    const w = await fight();
    const before = { ...w.row(ARIA) };
    ok(await w.act(ANA, { kind: 'action', action: 'other' }));
    expect(w.row(ARIA)).toStrictEqual({ ...before, actionUsed: true });
    const [line] = w.lines();
    expect(line).toMatchObject({ body: { what: 'action' } });
    expect(bodyOf(line as never)).not.toHaveProperty('action_id');
    expect(await w.act(ANA, { kind: 'action', action: 'other' })).toStrictEqual(
      refused('nothing_left'),
    );
  });
});
