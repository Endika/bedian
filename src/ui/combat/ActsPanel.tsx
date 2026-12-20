import { useEffect, useRef, useState } from 'preact/hooks';
import type { AreaPickRequest, AreaPlace } from '../../application/board/table/areaPicking';
import { CONDITION_IDS } from '../../application/board/table/conditionLabels';
import { attackResultText } from '../../application/combat/attackResult';
import { targetChoices } from '../../application/combat/attackTargets';
import type {
  Act,
  Acted,
  AttackSource,
  Economy,
  SaveSource,
} from '../../application/combat/CombatGateway';
import {
  ASK_SAVE,
  ATTACK_WITH,
  BACK,
  CANCEL,
  CUSTOM_ATTACK,
  CUSTOM_ATTACK_NAME,
  CUSTOM_SAVE,
  CUSTOM_SAVE_NAME,
  FIELD_LABELS,
  NO_ENTRIES,
  NO_STAT_BLOCK,
  NO_TARGET_TICKED,
  NO_TARGETS,
  PICK_TARGETS,
  pickTarget,
  SAVE_WITH,
  STAT_BLOCK_FAILED,
  STAT_BLOCK_LOADING,
  TOO_MANY_TARGETS,
} from '../../application/combat/combatTexts';
import {
  type AttackForm,
  attackAct,
  BLANK_ATTACK,
  BLANK_SAVE,
  customAttack,
  customSave,
  type EntryChoice,
  entryAttacks,
  entrySaves,
  MAX_SAVE_TARGETS,
  type SaveForm,
  saveAct,
  saveResultText,
} from '../../application/combat/gmActs';
import type { AreaMap } from '../../domain/board/areaCells';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import { AreaFields } from './AreaFields';
import { useAreaForm } from './useAreaForm';
import { useStatBlock } from './useStatBlock';

/** What the menu of a creature in turn offers the game master to do with it. */
export type ActsRequest = {
  kind: 'attack' | 'save';
  token: BoardToken;
  tokens: readonly BoardToken[];
  unit: DistanceUnit;
  /** The size of the map and the feet of a cell of it. */
  map: AreaMap;
  /** Where an area is put on the board: the menu hides while it is, and the form is told where it was put. */
  area: {
    picking: boolean;
    begin(label: string, request: AreaPickRequest, done: (place: AreaPlace) => void): void;
  };
  /** What went wrong with the last thing asked, in Spanish. */
  error: string | null;
  /** Asks for the act; the menu closes and says `describe(answer)` once the server did it. */
  run(act: Act, describe: (done: Acted) => string): Promise<void>;
  /** Back to the entries of the menu. */
  onCancel(): void;
};

type Chosen =
  | { kind: 'attack'; name: string; economy: Economy; source: AttackSource }
  | { kind: 'save'; name: string; economy: Economy; source: SaveSource };

type Stage = { step: 'list' } | { step: 'custom' } | { step: 'targets'; chosen: Chosen };

const LIST: Stage = { step: 'list' };

/** The entries of the stat block of the creature, or what to make up on the spot, and then who it is done to: inside the menu of the token. */
export function ActsPanel({
  kind,
  token,
  tokens,
  unit,
  map,
  area,
  error,
  run,
  onCancel,
}: ActsRequest) {
  const stat = useStatBlock(token.monsterId);
  const [stage, setStage] = useState<Stage>(LIST);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [attackForm, setAttackForm] = useState<AttackForm>(BLANK_ATTACK);
  const [saveForm, setSaveForm] = useState<SaveForm>(BLANK_SAVE);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const box = useRef<HTMLFieldSetElement>(null);
  const step = stage.step;

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('input, select, button')?.focus();
  }, [step, stat.state]);

  const entries =
    stat.monster === null
      ? []
      : kind === 'attack'
        ? entryAttacks(stat.monster, stat.damageTypes)
        : entrySaves(stat.monster, stat.abilities, stat.damageTypes);
  const targets = targetChoices(token, tokens, unit, map.cellFeet);
  const chosen = stage.step === 'targets' ? stage.chosen : null;
  const chooseEntry = ({ name, economy }: EntryChoice): Chosen => ({
    kind,
    name,
    economy,
    source: { entry: name },
  });
  const customName = kind === 'attack' ? CUSTOM_ATTACK_NAME : CUSTOM_SAVE_NAME;

  const areaForm = useAreaForm({
    unit,
    map,
    caster: token,
    candidates: tokens.filter(({ id }) => targets.some((target) => target.id === id)),
    firstTicked: ticked[0],
    tick: (ids) => setTicked((now) => [...now, ...ids.filter((id) => !now.includes(id))]),
    refuse: setProblem,
    label: chosen?.name ?? '',
    place: area.begin,
  });

  const go = (next: Stage) => {
    setProblem(null);
    areaForm.reset();
    setStage(next);
  };

  const send = async (act: Act, describe: (done: Acted) => string) => {
    setSending(true);
    setProblem(null);
    await run(act, describe);
    setSending(false);
  };

  const attackAt = (chosen: Chosen & { kind: 'attack' }, id: string, name: string) =>
    send(attackAct(id, chosen.source, chosen.economy), (done) =>
      attackResultText(done.attack, { attack: chosen.name, target: name }),
    );

  const askSave = (chosen: Chosen & { kind: 'save' }) => {
    if (ticked.length === 0) return setProblem(NO_TARGET_TICKED);
    if (ticked.length > MAX_SAVE_TARGETS) return setProblem(TOO_MANY_TARGETS);
    const { drawn } = areaForm;
    if (!drawn.ok) return setProblem(drawn.message);
    const names = Object.fromEntries(targets.map(({ id, name }) => [id, name]));
    return send(saveAct(ticked, chosen.source, chosen.economy, drawn.value), (done) =>
      saveResultText(done.saves, { save: chosen.name, targets: names }),
    );
  };

  const submitAttack = (event: Event) => {
    event.preventDefault();
    const made = customAttack(attackForm);
    if (!made.ok) return setProblem(made.message);
    go({
      step: 'targets',
      chosen: {
        kind: 'attack',
        name: CUSTOM_ATTACK_NAME,
        economy: 'action',
        source: { custom: made.value },
      },
    });
  };

  const submitSave = (event: Event) => {
    event.preventDefault();
    const made = customSave(saveForm);
    if (!made.ok) return setProblem(made.message);
    go({
      step: 'targets',
      chosen: {
        kind: 'save',
        name: CUSTOM_SAVE_NAME,
        economy: 'action',
        source: { custom: made.value },
      },
    });
  };

  const shown = problem ?? error;
  const typeOptions = (
    <>
      <option value="">{FIELD_LABELS.choose}</option>
      {stat.damageTypes.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </>
  );

  return (
    <fieldset class="token-menu-acts" ref={box}>
      <legend>
        {chosen !== null
          ? chosen.kind === 'attack'
            ? pickTarget(chosen.name)
            : PICK_TARGETS
          : stage.step === 'custom'
            ? customName
            : kind === 'attack'
              ? ATTACK_WITH
              : SAVE_WITH}
      </legend>
      {stage.step === 'list' ? (
        <>
          {stat.state === 'loading' ? <p class="token-menu-notice">{STAT_BLOCK_LOADING}</p> : null}
          {stat.state === 'failed' ? <p class="token-menu-notice">{STAT_BLOCK_FAILED}</p> : null}
          {stat.state === 'none' ? <p class="token-menu-notice">{NO_STAT_BLOCK}</p> : null}
          {stat.state === 'ready' && entries.length === 0 ? (
            <p class="token-menu-notice">{NO_ENTRIES}</p>
          ) : null}
          <ul class="token-menu-acts-list">
            {entries.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  class="token-menu-item token-menu-wrap"
                  onClick={() => go({ step: 'targets', chosen: chooseEntry(entry) })}
                >
                  {entry.label}
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                class="token-menu-item token-menu-wrap"
                onClick={() => go({ step: 'custom' })}
              >
                {kind === 'attack' ? CUSTOM_ATTACK : CUSTOM_SAVE}
              </button>
            </li>
          </ul>
        </>
      ) : stage.step === 'custom' && kind === 'attack' ? (
        <form class="token-menu-acts-form" onSubmit={submitAttack}>
          <label>
            {FIELD_LABELS.bonus}
            <input
              type="text"
              inputMode="numeric"
              autocomplete="off"
              class="control"
              value={attackForm.bonus}
              maxLength={4}
              onInput={(event) =>
                setAttackForm({ ...attackForm, bonus: event.currentTarget.value })
              }
            />
          </label>
          <label>
            {FIELD_LABELS.damage}
            <input
              type="text"
              autocomplete="off"
              class="control"
              value={attackForm.damage}
              maxLength={40}
              onInput={(event) =>
                setAttackForm({ ...attackForm, damage: event.currentTarget.value })
              }
            />
          </label>
          <label>
            {FIELD_LABELS.damageType}
            <select
              class="control"
              value={attackForm.damageTypeId}
              onChange={(event) =>
                setAttackForm({ ...attackForm, damageTypeId: event.currentTarget.value })
              }
            >
              {typeOptions}
            </select>
          </label>
          <label>
            {FIELD_LABELS.range}
            <select
              class="control"
              value={attackForm.range}
              onChange={(event) =>
                setAttackForm({
                  ...attackForm,
                  range: event.currentTarget.value === 'ranged' ? 'ranged' : 'melee',
                })
              }
            >
              <option value="melee">{FIELD_LABELS.melee}</option>
              <option value="ranged">{FIELD_LABELS.ranged}</option>
            </select>
          </label>
          <button type="submit" class="button">
            {FIELD_LABELS.next}
          </button>
        </form>
      ) : stage.step === 'custom' ? (
        <form class="token-menu-acts-form" onSubmit={submitSave}>
          <label>
            {FIELD_LABELS.ability}
            <select
              class="control"
              value={saveForm.abilityId}
              onChange={(event) =>
                setSaveForm({
                  ...saveForm,
                  abilityId: event.currentTarget.value as SaveForm['abilityId'],
                })
              }
            >
              <option value="">{FIELD_LABELS.choose}</option>
              {stat.abilities.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {FIELD_LABELS.dc}
            <input
              type="text"
              inputMode="numeric"
              autocomplete="off"
              class="control"
              value={saveForm.dc}
              maxLength={3}
              onInput={(event) => setSaveForm({ ...saveForm, dc: event.currentTarget.value })}
            />
          </label>
          <label>
            {FIELD_LABELS.damage}
            <input
              type="text"
              autocomplete="off"
              class="control"
              value={saveForm.damage}
              maxLength={40}
              onInput={(event) => setSaveForm({ ...saveForm, damage: event.currentTarget.value })}
            />
          </label>
          <label>
            {FIELD_LABELS.damageType}
            <select
              class="control"
              value={saveForm.damageTypeId}
              onChange={(event) =>
                setSaveForm({ ...saveForm, damageTypeId: event.currentTarget.value })
              }
            >
              {typeOptions}
            </select>
          </label>
          <label class="token-menu-check">
            <input
              type="checkbox"
              checked={saveForm.halfOnSuccess}
              onChange={(event) =>
                setSaveForm({ ...saveForm, halfOnSuccess: event.currentTarget.checked })
              }
            />{' '}
            {FIELD_LABELS.half}
          </label>
          <label>
            {FIELD_LABELS.condition}
            <select
              class="control"
              value={saveForm.conditionId}
              onChange={(event) =>
                setSaveForm({ ...saveForm, conditionId: event.currentTarget.value })
              }
            >
              <option value="">{FIELD_LABELS.noCondition}</option>
              {CONDITION_IDS.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" class="button">
            {FIELD_LABELS.next}
          </button>
        </form>
      ) : chosen?.kind === 'attack' ? (
        <>
          {targets.length === 0 ? <p class="token-menu-notice">{NO_TARGETS}</p> : null}
          <ul class="token-menu-acts-list">
            {targets.map((target) => (
              <li key={target.id}>
                <button
                  type="button"
                  class="token-menu-item token-menu-wrap"
                  disabled={sending}
                  onClick={() => attackAt(chosen, target.id, target.name)}
                >
                  {target.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <form
          class="token-menu-acts-form"
          onSubmit={(event) => {
            event.preventDefault();
            askSave(chosen as Chosen & { kind: 'save' });
          }}
        >
          <AreaFields unit={unit} picking={area.picking} {...areaForm.fields} />
          {targets.length === 0 ? <p class="token-menu-notice">{NO_TARGETS}</p> : null}
          {targets.map((target) => (
            <label key={target.id} class="token-menu-check">
              <input
                type="checkbox"
                checked={ticked.includes(target.id)}
                onChange={(event) =>
                  setTicked(
                    event.currentTarget.checked
                      ? [...ticked, target.id]
                      : ticked.filter((other) => other !== target.id),
                  )
                }
              />{' '}
              {target.label}
            </label>
          ))}
          <button type="submit" class="button" disabled={sending}>
            {ASK_SAVE}
          </button>
        </form>
      )}
      {shown === null ? null : (
        <p class="token-menu-notice form-error" role="alert">
          {shown}
        </p>
      )}
      <div class="token-menu-acts-end">
        {stage.step === 'list' ? null : (
          <button type="button" class="button button-quiet" onClick={() => go(LIST)}>
            {BACK}
          </button>
        )}
        <button type="button" class="button button-quiet" onClick={onCancel}>
          {CANCEL}
        </button>
      </div>
    </fieldset>
  );
}
