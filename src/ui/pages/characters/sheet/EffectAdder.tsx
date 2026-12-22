import { useMemo, useState } from 'preact/hooks';
import {
  advantageChoices,
  DAMAGE_DICE,
  effectWords,
  HEALING_DICE,
  MAX_HOMEBREW_TEXT,
} from '../../../../application/character/sheet/homebrewDraft';
import type { HomebrewEffect, HomebrewFoe } from '../../../../domain/character/Homebrew';
import type { RuleProfile } from '../../../../domain/rules/RuleProfile';
import { SelectField } from '../controls';

type Kind = HomebrewEffect['kind'];

const KINDS: readonly { readonly id: Kind; readonly label: string; readonly weapon: boolean }[] = [
  { id: 'attack', label: 'Mejor ataque y daño', weapon: true },
  { id: 'damage', label: 'Daño extra', weapon: true },
  { id: 'armor-class', label: 'Mejor clase de armadura', weapon: false },
  { id: 'healing', label: 'Curar', weapon: false },
  { id: 'resistance', label: 'Resistencia a un daño', weapon: false },
  { id: 'advantage', label: 'Ventaja en una tirada', weapon: false },
  { id: 'words', label: 'Escribirlo con mis palabras', weapon: false },
];

const BONUSES = ['1', '2', '3'];
const ANYONE = 'anyone';
const WORDS = 'words';

const plain = (values: readonly string[], prefix = '') =>
  values.map((value) => ({ id: value, label: `${prefix}${value}` }));

/** The fields of one more thing that the item does; each kind asks for its own. */
export function EffectAdder({
  profile,
  weapon,
  onAdd,
}: {
  readonly profile: RuleProfile;
  /** Whether the item is a weapon: only then can it change the attack. */
  readonly weapon: boolean;
  readonly onAdd: (effect: HomebrewEffect) => void;
}) {
  const [kind, setKind] = useState<Kind | null>(null);
  const [bonus, setBonus] = useState('1');
  const [damage, setDamage] = useState('1d6');
  const [damageTypeId, setDamageTypeId] = useState<string | null>(null);
  const [foe, setFoe] = useState(ANYONE);
  const [foeWords, setFoeWords] = useState('');
  const [healing, setHealing] = useState('2d4+2');
  const [rollId, setRollId] = useState<string | null>(null);
  const [words, setWords] = useState('');
  const rolls = useMemo(() => advantageChoices(profile), [profile]);
  const offered = KINDS.filter((option) => weapon || !option.weapon);
  const chosen = offered.some(({ id }) => id === kind) ? kind : null;

  const against = (): HomebrewFoe | null => {
    if (foe === ANYONE) return null;
    return foe === WORDS
      ? { kind: 'words', text: foeWords.trim() }
      : { kind: 'type', creatureTypeId: foe };
  };
  const effect = (): HomebrewEffect | null => {
    switch (chosen) {
      case 'attack':
      case 'armor-class':
        return { kind: chosen, bonus: Number(bonus) };
      case 'damage':
        return foe === WORDS && effectWords(foeWords) === null
          ? null
          : { kind: 'damage', dice: damage, damageTypeId, against: against() };
      case 'healing':
        return { kind: 'healing', dice: healing };
      case 'resistance':
        return damageTypeId === null ? null : { kind: 'resistance', damageTypeId };
      case 'advantage': {
        const roll = rolls.find(({ id }) => id === rollId);
        return roll === undefined ? null : { kind: 'advantage', on: roll.on };
      }
      case 'words': {
        const text = effectWords(words);
        return text === null ? null : { kind: 'words', text };
      }
      case null:
        return null;
    }
  };
  const ready = effect();
  const damageTypes = profile.damageTypes.map(({ id, name }) => ({ id, label: name }));

  return (
    <div class="sheet-effect-adder">
      <SelectField
        id="effect-kind"
        label="Añadir un efecto"
        value={chosen}
        empty="Elige qué hace"
        options={offered}
        onChange={(id) => setKind(id as Kind | null)}
      />
      {chosen === 'attack' || chosen === 'armor-class' ? (
        <SelectField
          id="effect-bonus"
          label="Cuánto suma"
          value={bonus}
          required
          empty=""
          options={plain(BONUSES, '+')}
          onChange={(id) => setBonus(id as string)}
        />
      ) : null}
      {chosen === 'damage' ? (
        <>
          <SelectField
            id="effect-dice"
            label="Cuánto daño"
            value={damage}
            required
            empty=""
            options={plain(DAMAGE_DICE)}
            onChange={(id) => setDamage(id as string)}
          />
          <SelectField
            id="effect-damage-type"
            label="Tipo de daño"
            value={damageTypeId}
            empty="El mismo del arma"
            options={damageTypes}
            onChange={setDamageTypeId}
          />
          <SelectField
            id="effect-foe"
            label="Contra quién"
            value={foe}
            required
            empty=""
            options={[
              { id: ANYONE, label: 'Cualquiera' },
              ...profile.creatureTypes.map(({ id, name }) => ({ id, label: name })),
              { id: WORDS, label: 'Otra cosa…' },
            ]}
            onChange={(id) => setFoe(id as string)}
          />
          {foe === WORDS ? (
            <div class="wz-field">
              <label for="effect-foe-words">Escribe contra quién</label>
              <p id="effect-foe-words-hint" class="wz-hint">
                Por ejemplo, goblins. Quien dirija la mesa dirá cuándo cuenta.
              </p>
              <input
                id="effect-foe-words"
                type="text"
                maxLength={MAX_HOMEBREW_TEXT}
                aria-describedby="effect-foe-words-hint"
                value={foeWords}
                onInput={(event) => setFoeWords(event.currentTarget.value)}
              />
            </div>
          ) : null}
        </>
      ) : null}
      {chosen === 'healing' ? (
        <SelectField
          id="effect-healing"
          label="Cuánto cura"
          value={healing}
          required
          empty=""
          options={plain(HEALING_DICE)}
          onChange={(id) => setHealing(id as string)}
        />
      ) : null}
      {chosen === 'resistance' ? (
        <SelectField
          id="effect-resistance"
          label="Resistencia a"
          value={damageTypeId}
          empty="Elige un tipo de daño"
          options={damageTypes}
          onChange={setDamageTypeId}
        />
      ) : null}
      {chosen === 'advantage' ? (
        <SelectField
          id="effect-roll"
          label="En qué tirada"
          value={rollId}
          empty="Elige una tirada"
          options={rolls}
          onChange={setRollId}
        />
      ) : null}
      {chosen === 'words' ? (
        <div class="wz-field">
          <label for="effect-words">Qué hace, con tus palabras</label>
          <p id="effect-words-hint" class="wz-hint">
            La app no lo calcula: lo lee quien dirija la mesa cuando se use.
          </p>
          <textarea
            id="effect-words"
            rows={2}
            maxLength={MAX_HOMEBREW_TEXT}
            aria-describedby="effect-words-hint"
            value={words}
            onInput={(event) => setWords(event.currentTarget.value)}
          />
        </div>
      ) : null}
      {chosen === null ? null : (
        <button
          type="button"
          class="button button-quiet"
          disabled={ready === null}
          onClick={() => onAdd(ready as HomebrewEffect)}
        >
          Añadir este efecto
        </button>
      )}
    </div>
  );
}
