import type { BoardToken } from '../../../src/domain/board/BoardToken';

export const boardToken = (overrides: Partial<BoardToken> = {}): BoardToken => ({
  id: 't1',
  side: 'party',
  ownerId: 'u1',
  characterId: null,
  x: 0,
  y: 0,
  size: 1,
  category: 'medium',
  label: 'Aldara',
  speedFeet: 30,
  light: null,
  visibleToParty: false,
  hidden: false,
  ...overrides,
});
