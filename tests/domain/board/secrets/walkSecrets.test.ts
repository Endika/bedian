import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import type { Trap, Zone } from '../../../../src/domain/board/GridMap';
import { newTriggers, trapCut } from '../../../../src/domain/board/secrets/walkSecrets';

const WIDTH = 10;
const at = (x: number, y = 0) => y * WIDTH + x;
const row = (...xs: number[]): Cell[] => xs.map((x) => ({ x, y: 0 }));
const START = { x: 0, y: 0 };

const TRAP: Trap = {
  abilityId: 'dex',
  dc: 13,
  damage: '2d10',
  damageTypeId: 'bludgeoning',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
};
const zone = (
  id: string,
  kind: Zone['kind'],
  cells: number[],
  extra: Partial<Zone> = {},
): Zone => ({
  id,
  kind,
  name: id,
  dc: 12,
  skillId: null,
  cells,
  ...extra,
});
const armed = () => true;

describe('where a walk is cut', () => {
  it('is at the first trap it goes into, with the cells it walks to be there', () => {
    const zones = [
      zone('lejos', 'trap', [at(6)], { trap: TRAP }),
      zone('cerca', 'trap', [at(3)], { trap: TRAP }),
    ];
    const cut = trapCut({ width: WIDTH, zones }, armed, START, row(1, 2, 3, 4, 5, 6), 1);
    expect(cut?.zone.id).toBe('cerca');
    expect(cut?.steps).toBe(3);
  });

  it('does not stop for a trap that says nothing of what it does, a secret, a trigger or an area', () => {
    const zones = [
      zone('sin-datos', 'trap', [at(1)]),
      zone('secreto', 'secret', [at(1)], { trap: TRAP }),
      zone('aviso', 'trigger', [at(1)], { trap: TRAP }),
      zone('sala', 'area', [at(1)], { trap: TRAP }),
    ];
    expect(trapCut({ width: WIDTH, zones }, armed, START, row(1, 2), 1)).toBeNull();
  });
});

describe('the triggers a walk steps on', () => {
  const zones = [
    zone('aviso', 'trigger', [at(2)]),
    zone('otro', 'trigger', [at(4)]),
    zone('losa', 'trap', [at(3)], { trap: TRAP }),
  ];

  it('are the zones of the kind trigger that it goes into, in the order of the walk', () => {
    expect(
      newTriggers({ width: WIDTH, zones }, new Set(), START, row(1, 2, 3, 4), 1),
    ).toStrictEqual(['aviso', 'otro']);
  });
});
