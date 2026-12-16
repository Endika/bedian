import type { AccountError, AccountGateway } from '../../src/application/account/AccountGateway';

type FakeAccountOptions = {
  userId?: string;
  email?: string;
  displayName?: string;
  createdAt?: string;
  dieColor?: string | null;
  failWith?: AccountError;
  onDeleted?: () => void;
};

export type FakeAccount = AccountGateway & {
  calls: string[];
  displayName(): string;
  dieColor(): string | null;
};

export function createFakeAccount(options: FakeAccountOptions = {}): FakeAccount {
  const userId = options.userId ?? 'user-ana@example.com';
  const email = options.email ?? 'ana@example.com';
  const createdAt = options.createdAt ?? '2026-12-11T10:00:00.000Z';
  const calls: string[] = [];
  let displayName = options.displayName ?? 'ana';
  let dieColor = options.dieColor ?? null;
  const failure = options.failWith ? ({ ok: false, error: options.failWith } as const) : null;

  return {
    calls,
    displayName: () => displayName,
    dieColor: () => dieColor,

    async getProfile(id) {
      calls.push(`getProfile:${id}`);
      return failure ?? { ok: true, profile: { displayName, createdAt } };
    },

    async updateDisplayName(id, name) {
      calls.push(`updateDisplayName:${id}:${name}`);
      if (failure) return failure;
      displayName = name;
      return { ok: true };
    },

    async getDieColor(id) {
      calls.push(`getDieColor:${id}`);
      return failure ?? { ok: true, dieColor };
    },

    async updateDieColor(id, color) {
      calls.push(`updateDieColor:${id}:${color}`);
      if (failure) return failure;
      dieColor = color;
      return { ok: true };
    },

    async deleteOwnAccount() {
      calls.push('deleteOwnAccount');
      if (failure) return failure;
      options.onDeleted?.();
      return { ok: true };
    },

    async exportOwnData() {
      calls.push('exportOwnData');
      return failure ?? { ok: true, data: { userId, email, displayName, createdAt, dieColor } };
    },
  };
}
