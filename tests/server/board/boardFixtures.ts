import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { NO_BARS } from '../../../src/domain/board/tokenBars';
import { NO_CONDITIONS, NO_DEATH_SAVES } from '../../../src/domain/board/tokenConditions';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import type { LoadedBoard } from '../../../src/server/board/ports';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';

export const visionFor = (profileId: string) => (profileId === 'srd-5.2' ? srdVision : null);

export const BOARD = 'b0000000-0000-4000-8000-000000000001';
const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
export const T1 = 'a0000000-0000-4000-8000-000000000001';
export const T2 = 'a0000000-0000-4000-8000-000000000002';
export const FOE = 'a0000000-0000-4000-8000-000000000003';
export const HIDDEN_FOE = 'a0000000-0000-4000-8000-000000000004';

export const boardToken = (overrides: Partial<BoardToken> = {}): BoardToken => ({
  id: T1,
  side: 'party',
  ownerId: 'u1',
  characterId: null,
  x: 0,
  y: 0,
  size: 1,
  category: 'medium',
  label: 'Aldara',
  ambientScript: null,
  monsterId: null,
  speedFeet: 30,
  darkvisionFeet: 0,
  light: null,
  visibleToParty: false,
  hidden: false,
  hpCurrent: null,
  hpMax: null,
  hpState: null,
  bars: NO_BARS,
  borderColor: null,
  noticeDc: null,
  conditions: NO_CONDITIONS,
  exhaustion: 0,
  deathSaves: NO_DEATH_SAVES,
  portraitAssetId: null,
  defaultPortrait: null,
  copyOf: null,
  cover: null,
  ...overrides,
});

/** An 8 by 8 board: Ana (u1) at (1,1), Ben (u2) at (6,6), a foe the party sees and one it does not. */
export function board(overrides: Partial<LoadedBoard> = {}, map?: GridMap): LoadedBoard {
  return {
    id: BOARD,
    campaignId: CAMPAIGN,
    profileId: 'srd-5.2',
    version: 7,
    active: true,
    map: map ?? { ...openMap(8, 8), fog: false },
    tokens: [
      boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }),
      boardToken({ id: T2, ownerId: 'u2', x: 6, y: 6, label: 'Bran' }),
      boardToken({
        id: FOE,
        side: 'foe',
        ownerId: null,
        x: 4,
        y: 4,
        label: 'Orco',
        visibleToParty: true,
      }),
      boardToken({
        id: HIDDEN_FOE,
        side: 'foe',
        ownerId: null,
        x: 4,
        y: 6,
        label: 'Sombra',
        hidden: true,
        visibleToParty: true,
      }),
    ],
    ...overrides,
  };
}

/** A store of that board where Ana and Ben are players and `gm` runs the table. */
export function table(overrides: Partial<LoadedBoard> = {}, map?: GridMap) {
  const store = createFakeBoardStore(board(overrides, map));
  store.setRole('u1', 'player');
  store.setRole('u2', 'player');
  store.setRole('gm', 'gm');
  return store;
}

const lamp = (id: string, x: number, y: number) => ({
  id,
  x,
  y,
  brightFeet: 10,
  dimFeet: 10,
  color: '#ffffff',
  flicker: 'none' as const,
  tokenId: null,
});

/**
 * An 8 by 8 map with fog and a wall across it between rows 2 and 3: neither side sees the other. The
 * only light is a lamp at (4,1) above the wall and one at (4,5) below it.
 */
export function walledAcross(): GridMap {
  let map: GridMap = {
    ...openMap(8, 8),
    fog: true,
    lights: [lamp('up', 4, 1), lamp('down', 4, 5)],
  };
  for (let x = 0; x < 8; x++) map = withEdge(map, { x, y: 2 }, { x, y: 3 }, { kind: 'wall' });
  return map;
}
