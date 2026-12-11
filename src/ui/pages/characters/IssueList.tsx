import type { StepId } from '../../../application/character/wizard/draft';
import { issueMessage } from '../../../application/character/wizard/issueMessages';
import { STEP_TITLES, stepOfIssue } from '../../../application/character/wizard/steps';
import type { WizardIssue } from '../../../application/character/wizard/validate';
import type { GrammaticalGender } from '../../../domain/character/Character';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';

interface Props {
  readonly id: string;
  readonly heading: string;
  readonly issues: readonly WizardIssue[];
  readonly profile: RuleProfile;
  readonly steps: readonly StepId[];
  readonly gender: GrammaticalGender | null;
  /** Makes each item a way to the step that puts it right. */
  readonly onGo?: (step: StepId) => void;
}

/** What is left to do, errors first; a warning is a suggestion and reads softer. */
export function IssueList({ id, heading, issues, profile, steps, gender, onGo }: Props) {
  const rows = issues
    .map((found) => ({ found, text: issueMessage(found, profile, gender) }))
    .filter(
      ({ found, text }, index, all) =>
        all.findIndex(
          (other) =>
            other.text === text && stepOfIssue(other.found, steps) === stepOfIssue(found, steps),
        ) === index,
    )
    .sort(
      (a, b) => Number(a.found.severity === 'warning') - Number(b.found.severity === 'warning'),
    );
  if (rows.length === 0) return null;
  return (
    <section id={id} class="wz-issues" aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`}>{heading}</h3>
      <ul>
        {rows.map(({ found, text }, index) => (
          <li
            key={`${found.code}-${found.subject}-${index}`}
            class={found.severity === 'warning' ? 'wz-warning' : 'wz-error'}
          >
            <span>
              {found.severity === 'warning' ? <strong>Aviso: </strong> : null}
              {text}
            </span>
            {onGo ? (
              <button type="button" class="wz-link" onClick={() => onGo(stepOfIssue(found, steps))}>
                Ir a «{STEP_TITLES[stepOfIssue(found, steps)]}»
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
