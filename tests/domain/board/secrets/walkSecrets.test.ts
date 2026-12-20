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

  it('is nowhere when the walk goes into no trap', () => {
    const zones = [zone('losa', 'trap', [at(8)], { trap: TRAP })];
    expect(trapCut({ width: WIDTH, zones }, armed, START, row(1, 2), 1)).toBeNull();
  });

  it('lets the creature through a trap that is not armed, and meets the next one', () => {
    const zones = [
      zone('apagada', 'trap', [at(2)], { trap: TRAP }),
      zone('viva', 'trap', [at(4)], { trap: TRAP }),
    ];
    const cut = trapCut({ width: WIDTH, zones }, (id) => id === 'viva', START, row(1, 2, 3, 4), 1);
    expect(cut).toMatchObject({ steps: 4 });
    expect(cut?.zone.id).toBe('viva');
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

  it('does not count the trap the creature already stands on, and counts it again when it comes back', () => {
    const zones = [zone('losa', 'trap', [at(0), at(1)], { trap: TRAP })];
    expect(trapCut({ width: WIDTH, zones }, armed, START, row(1, 2), 1)).toBeNull();
    expect(trapCut({ width: WIDTH, zones }, armed, START, row(2, 1), 1)).toMatchObject({
      steps: 2,
    });
  });

  it('goes by the footprint of a large creature', () => {
    const zones = [zone('losa', 'trap', [at(2, 1)], { trap: TRAP })];
    expect(trapCut({ width: WIDTH, zones }, armed, START, row(1), 2)).toMatchObject({ steps: 1 });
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

  it('leave out the ones somebody had stepped on', () => {
    expect(
      newTriggers({ width: WIDTH, zones }, new Set(['aviso']), START, row(1, 2, 3, 4), 1),
    ).toStrictEqual(['otro']);
  });

  it('are none when the walk goes into none', () => {
    expect(newTriggers({ width: WIDTH, zones }, new Set(), START, row(1), 1)).toStrictEqual([]);
  });
});
