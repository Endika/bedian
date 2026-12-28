import { describe, expect, test } from 'vitest';
import type { Reactor } from '../../../src/domain/mechanics/CombatPolicy';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import type { CombatantRow, Fighter } from '../../../src/server/combat/ports';
import { threatsTo } from '../../../src/server/combat/reactors';
import { boardToken } from '../board/boardFixtures';

const row = (over: Partial<CombatantRow> = {}): CombatantRow => ({
  tokenId: 'g',
  position: 1,
  initiative: 10,
  initiativeBonus: 0,
  surprised: false,
  controller: 'gm',
  seatId: null,
  movedFeet: 0,
  dashes: 0,
  actionUsed: false,
  bonusUsed: false,
  attacksMade: 0,
  disengaged: false,
  dodging: false,
  reactionUsed: false,
  surged: false,
  marks: [],
  aftermath: [],
  holdReaction: false,
  fellRound: null,
  ...over,
});

const goblin: Fighter = {
  initiativeModifier: 0,
  attacksPerAction: 2,
  attacks: [
    {
      source: 'entry',
      id: 'Garras',
      name: 'Garras',
      bonus: 4,
      reachFeet: 5,
      normalFeet: null,
      longFeet: null,
      damage: [],
    },
  ],
};

const walker = boardToken({ id: 'w', side: 'party' });
const foe = boardToken({ id: 'g', side: 'foe', speedFeet: 40, exhaustion: 1 });

describe('the creatures that could attack a walker that leaves them', () => {
  test('are asked of the rules with what the creature is: its speed, its attacks and how it stands', () => {
    const asked: Reactor[] = [];
    const policy = {
      ...srdCombat,
      provokes: (_: unknown, reactor: Reactor) => {
        asked.push(reactor);
        return true;
      },
    };
    const threats = threatsTo(walker, row(), [{ token: foe, row: row(), fighter: goblin }], policy);
    expect(threats).toStrictEqual([{ tokenId: 'g', reachFeet: 5 }]);
    expect(asked[0]?.allowance).toStrictEqual(
      srdCombat.allowance(
        { speedFeet: 40, attacksPerAction: 2 },
        { conditions: [], exhaustion: 1, dodging: false },
      ),
    );
    expect(asked[0]?.allowance.attacksPerAction).toBe(2);
  });
});
