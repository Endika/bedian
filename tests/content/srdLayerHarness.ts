import { beforeAll } from 'vitest';
import { loadSrdLayer } from '../../src/content/srd-5.2';
import glossaryTerms from '../../src/content/srd-5.2/glossary.es.json';
import monsterTexts from '../../src/content/srd-5.2/glossary.monsters.es.json';
import type { RuleProfile } from '../../src/domain/rules/RuleProfile';
import { type ProfileLayer, resolveProfile } from '../../src/domain/rules/resolveProfile';

export let layer: ProfileLayer;

export let profile: RuleProfile;

export const byId = <T extends { readonly id: string }>(list: readonly T[], id: string): T => {
  const found = list.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`No entry "${id}"`);
  }
  return found;
};

export const glossary = { ...glossaryTerms, monsters: monsterTexts };

export function withTheSrdLayer() {
  beforeAll(async () => {
    layer = await loadSrdLayer();
    profile = resolveProfile([layer]);
  });
}
