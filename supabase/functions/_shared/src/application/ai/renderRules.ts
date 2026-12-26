// Generated from src/application/ai/renderRules.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import { list } from './promptText.ts';

export function renderRules(profile: RuleProfile): string {
  return [
    `# Rules in play: ${profile.name}`,
    `Mechanics: ${profile.mechanicsId}. Base currency: ${profile.baseCurrencyId}. Maximum level: ${profile.maxLevel}.`,
    list(
      'Abilities',
      profile.abilities.map((a) => `${a.id} ${a.name}`),
    ),
    list(
      'Skills',
      profile.skills.map((s) => `${s.id} ${s.name} (${s.ability})`),
    ),
    list(
      'Classes',
      profile.classes.map((c) => `${c.id} ${c.name.masculine}`),
    ),
    list(
      'Species',
      profile.species.map((s) => `${s.id} ${s.name}`),
    ),
    list(
      'Conditions',
      profile.conditions.map((c) => `${c.id} ${c.name}`),
    ),
    list(
      'Damage types',
      profile.damageTypes.map((d) => `${d.id} ${d.name}`),
    ),
  ].join('\n');
}
