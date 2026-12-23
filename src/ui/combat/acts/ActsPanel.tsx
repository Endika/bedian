import { useEffect, useRef, useState } from 'preact/hooks';
import type { AreaPickRequest, AreaPlace } from '../../../application/board/table/areaPicking';
import { attackResultText } from '../../../application/combat/attackResult';
import { type TargetChoice, targetChoices } from '../../../application/combat/attackTargets';
import type {
  Act,
  Acted,
  AttackSource,
  Economy,
  SaveSource,
} from '../../../application/combat/CombatGateway';
import {
  ATTACK_WITH,
  BACK,
  CANCEL,
  CUSTOM_ATTACK_NAME,
  CUSTOM_SAVE_NAME,
  PICK_TARGETS,
  pickTarget,
  SAVE_WITH,
} from '../../../application/combat/combatTexts';
import {
  attackAct,
  BLANK_ATTACK,
  BLANK_SAVE,
  customAttack,
  customSave,
  type EntryChoice,
  saveAct,
  saveResultText,
} from '../../../application/combat/gmActs';
import type { AreaMap, AreaTemplate } from '../../../domain/board/areaCells';
import type { BoardToken } from '../../../domain/board/BoardToken';
import type { DistanceUnit } from '../../../domain/campaign/distanceUnit';
import { useStatBlock } from '../useStatBlock';
import { CustomAttackForm, CustomSaveForm } from './CustomActs';
import { Entries } from './Entries';
import { AttackTargets, SaveTargets } from './Targets';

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

const legendOf = (kind: ActsRequest['kind'], stage: Stage): string => {
  const attacks = kind === 'attack';
  if (stage.step === 'targets') return attacks ? pickTarget(stage.chosen.name) : PICK_TARGETS;
  if (stage.step === 'custom') return attacks ? CUSTOM_ATTACK_NAME : CUSTOM_SAVE_NAME;
  return attacks ? ATTACK_WITH : SAVE_WITH;
};

/** The entries of the stat block of the creature, or what to make up on the spot, and then who it is done to: inside the menu of the token. */
export function ActsPanel(request: ActsRequest) {
  const { kind, token, tokens, unit, map, error, run, onCancel } = request;
  const stat = useStatBlock(token.monsterId);
  const [stage, setStage] = useState<Stage>(LIST);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [attackForm, setAttackForm] = useState(BLANK_ATTACK);
  const [saveForm, setSaveForm] = useState(BLANK_SAVE);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const box = useRef<HTMLFieldSetElement>(null);
  const step = stage.step;

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('input, select, button')?.focus();
  }, [step, stat.state]);

  const targets = targetChoices(token, tokens, unit, map.cellFeet);

  const go = (next: Stage) => {
    setProblem(null);
    setStage(next);
  };
  const choose = (chosen: Chosen) => go({ step: 'targets', chosen });

  const chooseEntry = ({ name, economy }: EntryChoice) =>
    choose({ kind, name, economy, source: { entry: name } });

  const chooseAttack = () => {
    const made = customAttack(attackForm);
    if (!made.ok) return setProblem(made.message);
    choose({
      kind: 'attack',
      name: CUSTOM_ATTACK_NAME,
      economy: 'action',
      source: { custom: made.value },
    });
  };

  const chooseSave = () => {
    const made = customSave(saveForm);
    if (!made.ok) return setProblem(made.message);
    choose({
      kind: 'save',
      name: CUSTOM_SAVE_NAME,
      economy: 'action',
      source: { custom: made.value },
    });
  };

  const send = async (act: Act, describe: (done: Acted) => string) => {
    setSending(true);
    setProblem(null);
    await run(act, describe);
    setSending(false);
  };

  const attack = ({ name, source, economy }: Chosen & { kind: 'attack' }, target: TargetChoice) =>
    send(attackAct(target.id, source, economy), (done) =>
      attackResultText(done.attack, { attack: name, target: target.name }),
    );

  const askSave = (
    { name, source, economy }: Chosen & { kind: 'save' },
    area: AreaTemplate | null,
  ) => {
    const names = Object.fromEntries(targets.map((target) => [target.id, target.name]));
    return send(saveAct(ticked, source, economy, area), (done) =>
      saveResultText(done.saves, { save: name, targets: names }),
    );
  };

  const content = () => {
    if (stage.step === 'list') {
      return (
        <Entries
          kind={kind}
          stat={stat}
          onEntry={chooseEntry}
          onCustom={() => go({ step: 'custom' })}
        />
      );
    }
    if (stage.step === 'custom') {
      return kind === 'attack' ? (
        <CustomAttackForm
          form={attackForm}
          stat={stat}
          onChange={setAttackForm}
          onSubmit={chooseAttack}
        />
      ) : (
        <CustomSaveForm form={saveForm} stat={stat} onChange={setSaveForm} onSubmit={chooseSave} />
      );
    }
    const { chosen } = stage;
    return chosen.kind === 'attack' ? (
      <AttackTargets
        targets={targets}
        sending={sending}
        onAttack={(target) => attack(chosen, target)}
      />
    ) : (
      <SaveTargets
        {...request}
        name={chosen.name}
        targets={targets}
        ticked={ticked}
        sending={sending}
        onTicked={setTicked}
        onRefused={setProblem}
        onAsk={(area) => askSave(chosen, area)}
      />
    );
  };

  const shown = problem ?? error;
  return (
    <fieldset class="token-menu-acts" ref={box}>
      <legend>{legendOf(kind, stage)}</legend>
      {content()}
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
