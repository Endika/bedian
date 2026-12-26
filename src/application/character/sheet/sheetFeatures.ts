import type { GrammaticalGender } from '../../../domain/character/Character';
import type {
  SheetFeatureGroup as FeatureGroupFacts,
  SheetTitle,
} from '../../../domain/mechanics/SheetLayout';
import type { Trait } from '../../../domain/rules/RuleProfile';
import { genderedName } from '../wizard/names';

export interface SheetFeature {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export interface SheetFeatureGroup {
  readonly id: string;
  readonly title: string;
  readonly features: readonly SheetFeature[];
}

export const titleText = (title: SheetTitle, gender: GrammaticalGender): string =>
  typeof title === 'string' ? title : genderedName(title, gender);

const asFeature = ({ id, name, description }: Trait): SheetFeature => ({ id, name, description });

export function featureGroups(
  groups: readonly FeatureGroupFacts[],
  gender: GrammaticalGender,
): SheetFeatureGroup[] {
  return groups.map(({ id, title, features }) => ({
    id,
    title: titleText(title, gender),
    features: features.map(asFeature),
  }));
}
