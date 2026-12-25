import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { RestBoard, RestSheet } from '../../../src/server/rest/ports';
import { boardToken } from '../board/boardFixtures';

export const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
export const GM = 'gm-1';
export const ANA = 'ana-1';
export const KEY = 'e0000000-0000-4000-8000-000000000001';
export const BOARD_A = 'b0000000-0000-4000-8000-00000000000a';
export const BOARD_B = 'b0000000-0000-4000-8000-00000000000b';
export const ALDARA = 'ca000000-0000-4000-8000-000000000001';
export const BRUNO = 'ca000000-0000-4000-8000-000000000002';
export const CLARA = 'ca000000-0000-4000-8000-000000000003';

const tokenId = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A token of a character: hit points live on the sheet, so the token has none. */
export const characterToken = (
  n: number,
  characterId: string,
  overrides: Partial<BoardToken> = {},
) =>
  boardToken({
    id: tokenId(n),
    characterId,
    label: `Token ${n}`,
    hpCurrent: null,
    hpMax: null,
    ...overrides,
  });

export const sheet = (overrides: Partial<RestSheet> = {}): RestSheet => ({
  updatedAt: '2026-12-19T20:00:00.123456+00:00',
  hitPoints: 5,
  maxHitPoints: 20,
  temporaryHitPoints: 3,
  constitutionModifier: 2,
  classDice: [{ level: 3, die: 10 }],
  counters: [],
  saveBonuses: { con: 2 },
  items: {},
  ...overrides,
});

export const board = (id: string, tokens: BoardToken[], version = 7): RestBoard => ({
  id,
  version,
  tokens,
});
