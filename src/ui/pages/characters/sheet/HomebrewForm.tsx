import { useRef, useState } from 'preact/hooks';
import {
  type AddableItem,
  addableItems,
  addableSpells,
} from '../../../../application/character/sheet/addItem';
import { effectText } from '../../../../application/character/sheet/homebrew';
import {
  draftProblems,
  EMPTY_DRAFT,
  effectKinds,
  type HomebrewDraft,
  homebrewFrom,
  homebrewVerdict,
  MAX_HOMEBREW_CHARGES,
  MAX_HOMEBREW_EFFECTS,
  MAX_HOMEBREW_NAME,
  MAX_HOMEBREW_TEXT,
  withEffect,
  withSpell,
} from '../../../../application/character/sheet/homebrewDraft';
import type { DossierTreasure } from '../../../../domain/campaign/dossier/Dossier';
import type {
  HomebrewItem,
  HomebrewOrigin,
  HomebrewSpent,
} from '../../../../domain/character/Homebrew';
import { standardMechanics } from '../../../../domain/mechanics/MechanicsRegistry';
import type { RuleProfile } from '../../../../domain/rules/RuleProfile';
import { SelectField } from '../controls';
import { EffectAdder } from './EffectAdder';
import { ItemPicker } from './ItemPicker';
import { NumberField } from './NumberField';
import { PicturePicker } from './PicturePicker';

const KINDS = [
  { id: 'item', label: 'Un objeto' },
  { id: 'spell', label: 'Un conjuro' },
];

const ITEM_BASE = {
  label: 'De qué objeto parte',
  searchLabel: 'Buscar el objeto del que parte',
  empty: 'Elige un objeto',
  find: addableItems,
};
const SPELL_BASE = {
  label: 'De qué conjuro parte',
  searchLabel: 'Buscar el conjuro del que parte',
  empty: 'Elige un conjuro',
  find: addableSpells,
};

const USES: readonly { readonly id: HomebrewDraft['uses']; readonly label: string }[] = [
  { id: 'always', label: 'Siempre que quieras' },
  { id: 'daily', label: 'Una vez al día' },
  { id: 'charges', label: 'Un número de usos' },
];

const WHEN_SPENT: readonly { readonly id: HomebrewSpent; readonly label: string }[] = [
  { id: 'plain', label: 'Vuelve a ser un objeto normal' },
  { id: 'gone', label: 'Desaparece' },
  { id: 'recharge', label: 'Se puede recargar' },
];

/** The day here, as `2026-12-22`. */
const today = (): string => new Date().toLocaleDateString('sv-SE');

function TextField({
  id,
  label,
  hint,
  value,
  max,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly value: string;
  readonly max: number;
  readonly onChange: (text: string) => void;
}) {
  return (
    <div class="wz-field">
      <label for={id}>{label}</label>
      {hint === undefined ? null : (
        <p id={`${id}-hint`} class="wz-hint">
          {hint}
        </p>
      )}
      <input
        id={id}
        type="text"
        autocomplete="off"
        maxLength={max}
        aria-describedby={hint === undefined ? undefined : `${id}-hint`}
        value={value}
        onInput={(event) => onChange(event.currentTarget.value)}
      />
    </div>
  );
}

/** Makes an item from one of the rules, saying all along whether it is within them for the level. */
export function HomebrewForm({
  profile,
  level,
  madeBy,
  origin,
  treasures = [],
  onMake,
  onCancel,
}: {
  readonly profile: RuleProfile;
  readonly level: number;
  readonly madeBy: string;
  readonly origin: HomebrewOrigin;
  /** What the game master planned to give, to start from; only they see the notes. */
  readonly treasures?: readonly DossierTreasure[];
  readonly onMake: (item: HomebrewItem) => void;
  readonly onCancel: () => void;
}) {
  const [draft, setDraft] = useState<HomebrewDraft>({ ...EMPTY_DRAFT, madeBy });
  const [base, setBase] = useState<AddableItem | null>(null);
  const [treasure, setTreasure] = useState<DossierTreasure | null>(null);
  const [asked, setAsked] = useState(false);
  const [sending, setSending] = useState(false);
  const problemsRef = useRef<HTMLDivElement>(null);
  const effectsRef = useRef<HTMLHeadingElement>(null);
  const edit = (change: Partial<HomebrewDraft>) => setDraft((found) => ({ ...found, ...change }));
  const policy = standardMechanics.forProfile(profile).homebrew;
  const problems = draftProblems(draft, profile);
  const verdict = homebrewVerdict(draft, profile, policy, level);
  const make = () => {
    const { baseItemId } = draft;
    if (problems.length > 0 || baseItemId === null) {
      setAsked(true);
      problemsRef.current?.focus();
      return;
    }
    onMake(
      homebrewFrom({ ...draft, baseItemId }, profile, policy, level, {
        id: crypto.randomUUID(),
        today: today(),
        origin,
      }),
    );
  };
  return (
    <fieldset class="sheet-add sheet-homebrew-form no-print">
      <legend>Crear algo nuevo</legend>
      <p class="wz-hint">
        Se parte de algo que ya existe en las reglas y se le añade lo que lo hace especial.
      </p>
      {treasures.length === 0 ? null : (
        <>
          <SelectField
            id="homebrew-treasure"
            label="Partir de un tesoro del dosier"
            value={treasure?.id ?? ''}
            empty="Ninguno"
            options={treasures.map(({ id, name }) => ({ id, label: name }))}
            onChange={(id) => {
              const chosen = treasures.find((one) => one.id === id) ?? null;
              setTreasure(chosen);
              if (chosen !== null) edit({ name: chosen.name });
            }}
          />
          {treasure === null || treasure.notes === '' ? null : (
            <p class="wz-hint">Tus notas, que solo ves tú: {treasure.notes}</p>
          )}
        </>
      )}
      <TextField
        id="homebrew-name"
        label="Nombre de la creación"
        value={draft.name}
        max={MAX_HOMEBREW_NAME}
        onChange={(name) => edit({ name })}
      />
      <SelectField
        id="homebrew-kind"
        label="Qué es"
        value={draft.isSpell ? 'spell' : 'item'}
        required
        empty=""
        options={KINDS}
        onChange={(id) => {
          setBase(null);
          setDraft((found) => withSpell(found, id === 'spell'));
        }}
      />
      <ItemPicker
        key={draft.isSpell ? 'spell' : 'item'}
        id="homebrew-base"
        {...(draft.isSpell ? SPELL_BASE : ITEM_BASE)}
        profile={profile}
        value={base}
        onChange={(item) => {
          setBase(item);
          edit({ baseItemId: item === null ? null : item.id });
        }}
      />
      <PicturePicker
        busy={sending}
        onBusy={setSending}
        onChange={(imageAssetId) => edit({ imageAssetId })}
      />
      <h4 tabIndex={-1} ref={effectsRef}>
        Qué hace
      </h4>
      {draft.effects.length === 0 ? <p class="wz-hint">Todavía nada.</p> : null}
      <ul class="sheet-homebrew-effects">
        {draft.effects.map((effect) => {
          const text = effectText(effect, profile);
          return (
            <li key={text} class="sheet-homebrew-effect">
              <span>{text}</span>
              <button
                type="button"
                class="button button-quiet"
                aria-label={`Quitar: ${text}`}
                onClick={() => {
                  edit({ effects: draft.effects.filter((other) => other !== effect) });
                  effectsRef.current?.focus();
                }}
              >
                Quitar
              </button>
            </li>
          );
        })}
      </ul>
      {draft.effects.length < MAX_HOMEBREW_EFFECTS ? (
        <EffectAdder
          key={`${draft.isSpell}:${draft.effects.length}`}
          profile={profile}
          kinds={effectKinds(draft, profile)}
          sameDamage={draft.isSpell ? 'El mismo del conjuro' : 'El mismo del arma'}
          onAdd={(effect) => {
            setDraft((found) => withEffect(found, effect, profile));
            effectsRef.current?.focus();
          }}
        />
      ) : (
        <p class="wz-hint">Ya no caben más efectos.</p>
      )}
      <TextField
        id="homebrew-cost"
        label="A cambio de qué"
        hint="Solo si tiene un precio."
        value={draft.cost}
        max={MAX_HOMEBREW_TEXT}
        onChange={(cost) => edit({ cost })}
      />
      {draft.isSpell ? (
        <p class="wz-hint">Se lanza como el conjuro del que parte, y gasta lo mismo.</p>
      ) : (
        <SelectField
          id="homebrew-uses"
          label="Cuántas veces se usa"
          value={draft.uses}
          required
          empty=""
          options={USES}
          onChange={(uses) => edit({ uses: uses as HomebrewDraft['uses'] })}
        />
      )}
      {draft.uses === 'charges' ? (
        <>
          <NumberField
            id="homebrew-charges"
            label="Usos que tiene"
            value={draft.charges}
            min={1}
            max={MAX_HOMEBREW_CHARGES}
            onCommit={(charges) => edit({ charges })}
          />
          <SelectField
            id="homebrew-spent"
            label="Cuando se gasta"
            value={draft.whenSpent}
            required
            empty=""
            options={WHEN_SPENT}
            onChange={(whenSpent) => edit({ whenSpent: whenSpent as HomebrewSpent })}
          />
        </>
      ) : null}
      <TextField
        id="homebrew-purpose"
        label="Para qué se creó"
        hint="Una frase. Dentro de un año es lo que recordaréis."
        value={draft.purpose}
        max={MAX_HOMEBREW_TEXT}
        onChange={(purpose) => edit({ purpose })}
      />
      <TextField
        id="homebrew-maker"
        label="Quién lo creó"
        value={draft.madeBy}
        max={MAX_HOMEBREW_NAME}
        onChange={(name) => edit({ madeBy: name })}
      />
      <div role="status">
        {verdict === null ? null : (
          <div class={`sheet-homebrew-verdict sheet-homebrew-verdict-${verdict.kind}`}>
            <strong>{verdict.title}</strong>
            <p>{verdict.text}</p>
          </div>
        )}
      </div>
      <div role="alert" tabIndex={-1} ref={problemsRef}>
        {asked && problems.length > 0 ? (
          <ul>
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}
      </div>
      <div class="sheet-item-actions">
        <button type="button" class="button button-quiet" onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" class="button" disabled={sending} onClick={make}>
          {verdict?.kind === 'breaks' ? 'Crear fuera de reglas' : 'Crear'}
        </button>
      </div>
    </fieldset>
  );
}
