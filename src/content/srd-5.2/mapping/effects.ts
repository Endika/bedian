import type { SourceEffects } from '../../../domain/rules/RuleProfile.ts';
import type { ClassFixes } from './fixes.ts';

export function mapEffects(table: ClassFixes['effects']): SourceEffects[] {
  return Object.entries(table).map(([id, effects]) => ({ id, effects }));
}
