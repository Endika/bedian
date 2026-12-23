import { CONDITION_IDS } from '../../../application/board/table/conditionLabels';
import { FIELD_LABELS } from '../../../application/combat/combatTexts';
import type { AttackForm, SaveForm } from '../../../application/combat/gmActs';
import type { StatBlock } from '../useStatBlock';
import { ActForm, Check, Options, Select, TextInput } from './fields';

type Props<Form> = {
  form: Form;
  stat: StatBlock;
  onChange(form: Form): void;
  onSubmit(): void;
};

/** An attack made up on the spot. */
export function CustomAttackForm({ form, stat, onChange, onSubmit }: Props<AttackForm>) {
  const change = (patch: Partial<AttackForm>) => onChange({ ...form, ...patch });
  return (
    <ActForm submit={FIELD_LABELS.next} onSubmit={onSubmit}>
      <TextInput
        label={FIELD_LABELS.bonus}
        inputMode="numeric"
        value={form.bonus}
        maxLength={4}
        onInput={(bonus) => change({ bonus })}
      />
      <TextInput
        label={FIELD_LABELS.damage}
        value={form.damage}
        maxLength={40}
        onInput={(damage) => change({ damage })}
      />
      <Select
        label={FIELD_LABELS.damageType}
        value={form.damageTypeId}
        onChange={(damageTypeId) => change({ damageTypeId })}
      >
        <Options none={FIELD_LABELS.choose} of={stat.damageTypes} />
      </Select>
      <Select
        label={FIELD_LABELS.range}
        value={form.range}
        onChange={(range) => change({ range: range as AttackForm['range'] })}
      >
        <option value="melee">{FIELD_LABELS.melee}</option>
        <option value="ranged">{FIELD_LABELS.ranged}</option>
      </Select>
    </ActForm>
  );
}

/** A saving throw made up on the spot. */
export function CustomSaveForm({ form, stat, onChange, onSubmit }: Props<SaveForm>) {
  const change = (patch: Partial<SaveForm>) => onChange({ ...form, ...patch });
  return (
    <ActForm submit={FIELD_LABELS.next} onSubmit={onSubmit}>
      <Select
        label={FIELD_LABELS.ability}
        value={form.abilityId}
        onChange={(id) => change({ abilityId: id as SaveForm['abilityId'] })}
      >
        <Options none={FIELD_LABELS.choose} of={stat.abilities} />
      </Select>
      <TextInput
        label={FIELD_LABELS.dc}
        inputMode="numeric"
        value={form.dc}
        maxLength={3}
        onInput={(dc) => change({ dc })}
      />
      <TextInput
        label={FIELD_LABELS.damage}
        value={form.damage}
        maxLength={40}
        onInput={(damage) => change({ damage })}
      />
      <Select
        label={FIELD_LABELS.damageType}
        value={form.damageTypeId}
        onChange={(damageTypeId) => change({ damageTypeId })}
      >
        <Options none={FIELD_LABELS.choose} of={stat.damageTypes} />
      </Select>
      <Check
        label={FIELD_LABELS.half}
        checked={form.halfOnSuccess}
        onChange={(halfOnSuccess) => change({ halfOnSuccess })}
      />
      <Select
        label={FIELD_LABELS.condition}
        value={form.conditionId}
        onChange={(conditionId) => change({ conditionId })}
      >
        <Options none={FIELD_LABELS.noCondition} of={CONDITION_IDS} />
      </Select>
    </ActForm>
  );
}
