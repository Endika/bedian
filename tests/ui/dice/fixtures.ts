import type { RollMessage } from '../../../src/application/dice/RollMessage';

export function rollMessage(overrides: Partial<RollMessage> = {}): RollMessage {
  return {
    id: 'roll-1',
    campaignId: 'campaign-1',
    actorId: 'user-1',
    actorTokenId: null,
    spec: '1d20',
    purpose: '',
    dice: [{ term: 0, sides: 20, value: 14, discarded: false }],
    total: 14,
    success: null,
    hit: null,
    animSeed: 1234,
    visibility: 'public',
    commitment: null,
    source: 'server',
    createdAt: '2026-12-14T10:00:00.000Z',
    ...overrides,
  };
}

/** The tray locks its buttons with aria-disabled, so that the one that was pressed keeps the focus. */
export const isLocked = (button: Element): boolean =>
  button.getAttribute('aria-disabled') === 'true';
