import type { StepId } from '../../../application/character/wizard/draft';
import { STEP_TITLES, type StepStatus } from '../../../application/character/wizard/steps';

const STATUS_TEXT: Readonly<Record<StepStatus, string | null>> = {
  current: null,
  invalid: 'con cosas por revisar',
  complete: 'completo',
  pending: null,
};

const MARK: Readonly<Record<StepStatus, string>> = {
  current: '',
  invalid: '!',
  complete: '✓',
  pending: '',
};

export function StepIndicator({
  steps,
  statuses,
  onGo,
}: {
  readonly steps: readonly StepId[];
  readonly statuses: Readonly<Record<StepId, StepStatus>>;
  readonly onGo: (step: StepId) => void;
}) {
  return (
    <nav class="wz-steps" aria-label="Pasos del asistente">
      <ol>
        {steps.map((step, index) => {
          const status = statuses[step];
          const text = STATUS_TEXT[status];
          return (
            <li key={step} class={`wz-step wz-step-${status}`}>
              <button
                type="button"
                aria-current={status === 'current' ? 'step' : undefined}
                onClick={() => onGo(step)}
              >
                <span class="wz-step-number" aria-hidden="true">
                  {MARK[status] === '' ? index + 1 : MARK[status]}
                </span>
                <span class="wz-step-title">{STEP_TITLES[step]}</span>
                {text === null ? null : <span class="visually-hidden"> ({text})</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
