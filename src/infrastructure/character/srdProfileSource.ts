import type { ProfileSource } from '../../application/character/wizard/ProfileSource';
import { loadSrdLayer } from '../../content/srd-5.2/index';
import type { RuleProfile } from '../../domain/rules/RuleProfile';
import { resolveProfile } from '../../domain/rules/resolveProfile';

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
