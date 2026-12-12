import type { OpenRoll, RollMessage, RollResult } from '../../../src/application/dice/RollMessage';

type Overrides = Partial<Omit<RollMessage, 'result'>> & Partial<RollResult>;

/** An open roll; the result fields can be given directly. */
export function rollMessage(overrides: Overrides = {}): OpenRoll {
  const { dice, total, success, hit, ...rest } = overrides;
  return {
    id: 'roll-1',
    campaignId: 'campaign-1',
    actorId: 'user-1',
    actorTokenId: null,
    spec: '1d20',
    purpose: '',
    result: {
      dice: dice ?? [{ term: 0, sides: 20, value: 14, discarded: false }],
      total: total ?? 14,
      success: success ?? null,
      hit: hit ?? null,
    },
    animSeed: 1234,
    visibility: 'public',
    commitment: null,
    salt: null,
    source: 'server',
    createdAt: '2026-12-14T10:00:00.000Z',
    ...rest,
  };
}

export const HASH = 'a'.repeat(64);
export const SALT = 'b'.repeat(64);

/** A hidden roll that nobody has revealed. */
export function sealedMessage(overrides: Partial<RollMessage> = {}): RollMessage {
  return { ...rollMessage(), visibility: 'gm', commitment: HASH, result: null, ...overrides };
}

/** The tray locks its buttons with aria-disabled, so that the one that was pressed keeps the focus. */
export const isLocked = (button: Element): boolean =>
  button.getAttribute('aria-disabled') === 'true';
