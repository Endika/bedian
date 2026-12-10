import type { SourceEffects } from '../../../domain/rules/RuleProfile.ts';
import type { ClassFixes } from './fixes.ts';

/**
 * The effects of each source, in the order of the fix file. That the sources exist is checked when
 * the profile is resolved, as it is for every layer.
 */
export function mapEffects(table: ClassFixes['effects']): SourceEffects[] {
  return Object.entries(table).map(([id, effects]) => ({ id, effects }));
}
