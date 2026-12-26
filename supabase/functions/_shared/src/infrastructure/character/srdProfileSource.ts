// Generated from src/infrastructure/character/srdProfileSource.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ProfileSource } from '../../application/character/wizard/ProfileSource.ts';
import { loadSrdLayer } from '../../content/srd-5.2/index.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import { resolveProfile } from '../../domain/rules/resolveProfile.ts';

/** Without what making a character never reads. */
export function createSrdProfileSource(
  load: () => Promise<RuleProfile> = async () =>
    resolveProfile([await loadSrdLayer({ creationOnly: true })]),
): ProfileSource {
  let pending: Promise<RuleProfile> | null = null;
  return {
    load() {
      pending ??= load().catch((error: unknown) => {
        pending = null;
        throw error;
      });
      return pending;
    },
  };
}

/** With the monsters' stat blocks, for a table: their hit points and whether they speak. */
export const createSrdTableProfileSource = (): ProfileSource =>
  createSrdProfileSource(async () => resolveProfile([await loadSrdLayer()]));
