import type { TargetChoice } from '../../../application/combat/attackTargets';
import {
  ASK_SAVE,
  NO_TARGET_TICKED,
  NO_TARGETS,
  TOO_MANY_TARGETS,
} from '../../../application/combat/combatTexts';
import { MAX_SAVE_TARGETS } from '../../../application/combat/gmActs';
import type { AreaTemplate } from '../../../domain/board/areaCells';
import type { ActsRequest } from './ActsPanel';
import { AreaFields } from './AreaFields';
import { ActForm, Check, ListButton, Notice } from './fields';
import { useAreaForm } from './useAreaForm';

const Nobody = ({ targets }: { targets: readonly TargetChoice[] }) =>
  targets.length === 0 ? <Notice>{NO_TARGETS}</Notice> : null;

/** Who an attack may be made at: choosing one makes it. */
export function AttackTargets({
  targets,
  sending,
  onAttack,
}: {
  targets: readonly TargetChoice[];
  sending: boolean;
  onAttack(target: TargetChoice): void;
}) {
  return (
    <>
      <Nobody targets={targets} />
      <ul class="token-menu-acts-list">
        {targets.map((target) => (
          <ListButton key={target.id} disabled={sending} onClick={() => onAttack(target)}>
            {target.label}
          </ListButton>
        ))}
      </ul>
    </>
  );
}

type SaveTargetsProps = Pick<ActsRequest, 'token' | 'tokens' | 'unit' | 'map' | 'area'> & {
  name: string;
  targets: readonly TargetChoice[];
  ticked: readonly string[];
  sending: boolean;
  onTicked(ids: readonly string[]): void;
  onRefused(message: string): void;
  onAsk(area: AreaTemplate | null): void;
};

/** Who a saving throw is asked of, one by one or by the area it reaches. */
export function SaveTargets({
  token,
  tokens,
  unit,
  map,
  area,
  name,
  targets,
  ticked,
  sending,
  onTicked,
  onRefused,
  onAsk,
}: SaveTargetsProps) {
  const areaForm = useAreaForm({
    unit,
    map,
    caster: token,
    candidates: tokens.filter(({ id }) => targets.some((target) => target.id === id)),
    firstTicked: ticked[0],
    tick: (ids) => onTicked([...ticked, ...ids.filter((id) => !ticked.includes(id))]),
    refuse: onRefused,
    label: name,
    place: area.begin,
  });

  const ask = () => {
    if (ticked.length === 0) return onRefused(NO_TARGET_TICKED);
    if (ticked.length > MAX_SAVE_TARGETS) return onRefused(TOO_MANY_TARGETS);
    const { drawn } = areaForm;
    if (!drawn.ok) return onRefused(drawn.message);
    onAsk(drawn.value);
  };

  return (
    <ActForm submit={ASK_SAVE} disabled={sending} onSubmit={ask}>
      <AreaFields unit={unit} picking={area.picking} {...areaForm.fields} />
      <Nobody targets={targets} />
      {targets.map(({ id, label }) => (
        <Check
          key={id}
          label={label}
          checked={ticked.includes(id)}
          onChange={(on) => onTicked(on ? [...ticked, id] : ticked.filter((one) => one !== id))}
        />
      ))}
    </ActForm>
  );
}
