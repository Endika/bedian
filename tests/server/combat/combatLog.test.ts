import { describe, expect, test } from 'vitest';
import { effectLines } from '../../../src/server/combat/combatLog';
import { boardToken } from '../board/boardFixtures';

const actor = { kind: 'person', userId: 'u' } as const;
const nextId = async () => 'twin';

describe('what happens to a creature on nobody’s account', () => {
  test('is written for the game master alone when the group does not see the creature', async () => {
    const hidden = boardToken({ id: 'x', side: 'foe', hidden: true });
    expect(await effectLines(actor, { what: 'dead' }, hidden, null, nextId)).toStrictEqual([
      {
        actor,
        kind: 'combat_effect',
        visibility: 'gm',
        body: { what: 'dead', who: { token_id: 'x', name: hidden.label } },
      },
    ]);
  });

  test('is written for everybody, and names nobody that did it, when the group sees the creature', async () => {
    const seen = boardToken({ id: 'y', side: 'party' });
    const [line, ...rest] = await effectLines(
      actor,
      { what: 'heal', amount: 3 },
      seen,
      null,
      nextId,
    );
    expect(rest).toHaveLength(0);
    expect(line).toMatchObject({ visibility: 'all', body: { what: 'heal', amount: 3 } });
    expect(line?.body).not.toHaveProperty('by');
  });
});
