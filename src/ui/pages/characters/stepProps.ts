import type { WizardDraft } from '../../../application/character/wizard/draft';
import type { FeatSource } from '../../../application/character/wizard/origin';
import type { WizardAction } from '../../../application/character/wizard/WizardAction';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';

export interface StepProps {
  readonly profile: RuleProfile;
  readonly draft: WizardDraft;
  readonly dispatch: (action: WizardAction) => void;
}

/** Where an origin feat comes from, as a phrase that tells two feats of the same name apart. */
export const FEAT_SOURCES: Readonly<Record<FeatSource, string>> = {
  background: 'de tu trasfondo',
  species: 'de tu especie',
};
