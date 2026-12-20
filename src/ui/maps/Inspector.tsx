import { useEffect, useRef, useState } from 'preact/hooks';
import { CLUE_SENSE_HELP, clueReachText } from '../../application/board/editor/clueHelp';
import {
  applySrdTrap,
  placementProblem,
  rotateProp,
  setZoneClue,
  setZoneTrap,
  updateLight,
  updateToken,
  updateZone,
} from '../../application/board/editor/EditorCommand';
import {
  CATEGORY_LABELS,
  EDITOR_DISTANCE_UNIT,
  FLICKER_LABELS,
  LIGHT_PRESETS,
  lightPresetText,
  type Selection,
  SIDE_LABELS,
  ZONE_KIND_LABELS,
  ZONE_KINDS,
} from '../../application/board/editor/entities';
import { propRulesText, propSizeText } from '../../application/board/editor/propPicker';
import { placementMessage, removeSelection } from '../../application/board/editor/tools';
import {
  CUSTOM_TRAP_CHOICE,
  DEFAULT_TRAP,
  NO_TRAP_CHOICE,
  srdTrapById,
  TRAP_ABILITY_OPTIONS,
  TRAP_DAMAGE_TYPES,
  trapChoice,
} from '../../application/board/editor/trapHelp';
import { CLUE_SENSE_LABELS } from '../../application/board/secrets/clueWords';
import { CONDITION_IDS } from '../../application/board/table/conditionLabels';
import { LOAD_ERROR } from '../../application/compendium/messages';
import { sameClue } from '../../domain/board/clues';
import {
  CLUE_SENSES,
  CLUE_ZONE_KINDS,
  type Clue,
  type ClueSense,
  DEFAULT_CLUE_FEET,
  type FlickerKind,
  FOOTPRINT_OF,
  type GridMap,
  MAX_CLUE_FEET,
  MAX_CLUE_LENGTH,
  MAX_DC,
  MAX_LABEL_LENGTH,
  MAX_LIGHT_FEET,
  MAX_ZONE_NAME_LENGTH,
  MIN_CLUE_FEET,
  MIN_DC,
  SIZE_CATEGORIES,
  type SizeCategory,
  TOKEN_SIDES,
  type TokenSide,
  TRAP_ZONE_KINDS,
  type Trap,
  type TrapAbility,
  type Zone,
  type ZoneKind,
} from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import { type PropDefinition, propById } from '../../domain/board/propCatalog';
import { propsOf, turnedSize } from '../../domain/board/props';
import { SRD_TRAPS } from '../../domain/board/secrets/srdTraps';
import {
  type DistanceUnit,
  distanceFieldValue,
  distanceRangeMessage,
  distanceStep,
  distanceUnitName,
  parseDistance,
} from '../../domain/campaign/distanceUnit';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import { ConfirmBar } from './ConfirmBar';
import { SIDE_COLOURS } from './drawEntities';
import { cssColour } from './palette';

type Props = {
  map: GridMap;
  selection: Selection | null;
  onApply(map: GridMap): void;
  onClose(): void;
};

let fieldCount = 0;
/** A stable id for the message of a field, so that the input can point at it. */
const useMessageId = (): string => useRef(`field-message-${++fieldCount}`).current;

/** What a field hands over when the person is done: nothing when the map took it, or why it did not. */
type Refusal = string | null;

type FieldProps<T> = { label: string; value: T; onCommit(value: T): Refusal };

/** Applies a patch with `update`, and answers with `refusal` when the map would not take what was asked. */
function attempt<Patch extends object>(
  map: GridMap,
  current: Patch,
  patch: Partial<Patch>,
  update: (map: GridMap, patch: Partial<Patch>) => GridMap,
  onApply: (map: GridMap) => void,
  refusal: string,
): Refusal {
  const next = update(map, patch);
  if (next !== map) {
    onApply(next);
    return null;
  }
  const changes = (Object.keys(patch) as (keyof Patch)[]).some(
    (key) => current[key] !== patch[key],
  );
  return changes ? refusal : null;
}

const MAX_TRAP_DAMAGE_LENGTH = 24;
const ZONE_REFUSAL = 'La zona no acepta eso y sigue como estaba.';
const LIGHT_REFUSAL = 'Así la luz no alumbraría: deja al menos un radio.';
const TOKEN_REFUSAL = 'La ficha no se queda así y sigue como estaba.';

/** A text field that commits when the person is done with it (change), not on every key, and says why it refuses what it refuses. */
function TextField({
  label,
  value,
  max,
  onCommit,
  focusTarget,
  optional = false,
}: FieldProps<string> & { max: number; focusTarget?: string; optional?: boolean }) {
  const [text, setText] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const messageId = useMessageId();
  useEffect(() => setText(value), [value]);
  return (
    <div class="field-inline">
      <label for={`${messageId}-input`}>{label}</label>
      <input
        id={`${messageId}-input`}
        type="text"
        data-focus-target={focusTarget}
        value={text}
        maxLength={max}
        autocomplete="off"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? messageId : undefined}
        onInput={(event) => setText(event.currentTarget.value)}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (next.trim() === '' && !optional) {
            setError('No puede quedarse vacío.');
            return;
          }
          setError(null);
          if (onCommit(next)) setText(value);
        }}
      />
      {error ? (
        <span id={messageId} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** How a number field writes its value, reads what is typed and says what it refuses. */
type Codec = {
  show(value: number): string;
  /** The value the text means, or null when it is not one. */
  parse(raw: string): number | null;
  /** A bound of the range as the input attributes want it. */
  bound(value: number): number;
  rangeMessage(min: number, max: number): string;
};

const INTEGERS: Codec = {
  show: String,
  parse: (raw) => (raw !== '' && Number.isInteger(Number(raw)) ? Number(raw) : null),
  bound: (value) => value,
  rangeMessage: (min, max) => `Un número entero de ${min} a ${max}.`,
};

/** A field of distances: the value is in feet, what is shown and typed is in the unit. */
const distances = (unit: DistanceUnit): Codec => ({
  show: (value) => distanceFieldValue(value, unit),
  parse: (raw) => parseDistance(raw, unit),
  bound: (value) => Number(distanceFieldValue(value, unit)),
  rangeMessage: (min, max) => distanceRangeMessage(min, max, unit),
});

/** A number field with a range; empty means «none» when `optional`. Whole numbers unless it has a `codec`. */
function NumberField({
  label,
  value,
  min,
  max,
  step,
  optional,
  codec = INTEGERS,
  onCommit,
}: FieldProps<number | null> & {
  min: number;
  max: number;
  step?: number;
  optional?: boolean;
  codec?: Codec;
}) {
  const show = (shown: number | null): string => (shown === null ? '' : codec.show(shown));
  const [text, setText] = useState(show(value));
  const [error, setError] = useState<string | null>(null);
  const messageId = useMessageId();
  useEffect(() => setText(show(value)), [value]);
  return (
    <div class="field-inline">
      <label for={`${messageId}-input`}>{label}</label>
      <input
        id={`${messageId}-input`}
        type="number"
        inputMode="numeric"
        min={codec.bound(min)}
        max={codec.bound(max)}
        step={step}
        value={text}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? messageId : undefined}
        onInput={(event) => setText(event.currentTarget.value)}
        onChange={(event) => {
          const raw = event.currentTarget.value.trim();
          if (optional && raw === '') {
            setError(null);
            onCommit(null);
            return;
          }
          const number = codec.parse(raw);
          if (number === null || number < min || number > max) {
            setError(codec.rangeMessage(min, max));
            return;
          }
          setError(null);
          if (onCommit(number)) setText(show(value));
        }}
      />
      {error ? (
        <span id={messageId} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function SelectField<T extends string>({
  label,
  value,
  options,
  onCommit,
}: FieldProps<T> & { options: readonly { value: T; label: string }[] }) {
  const messageId = useMessageId();
  return (
    <div class="field-inline">
      <label for={`${messageId}-input`}>{label}</label>
      <select
        class="control"
        id={`${messageId}-input`}
        value={value}
        onChange={(event) => {
          // The select shows the map's value, not the one picked: the new render brings it in when
          // the map takes it.
          onCommit(event.currentTarget.value as T);
          event.currentTarget.value = value;
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A choice among a few options as a row of buttons, one pressed: quicker to read and to hit than a list. */
function Segmented<T extends string>({
  label,
  value,
  options,
  onCommit,
}: FieldProps<T> & { options: readonly { value: T; label: string; detail?: string }[] }) {
  return (
    <fieldset class="segmented">
      <legend>{label}</legend>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => option.value !== value && onCommit(option.value)}
        >
          {option.label}
          {option.detail ? <span class="segmented-detail"> {option.detail}</span> : null}
        </button>
      ))}
    </fieldset>
  );
}

/** The token as the plan shows it, in small: its body, its initial and the ring of its side. */
function TokenPreview({
  label,
  side,
  hidden,
}: {
  label: string;
  side: TokenSide;
  hidden: boolean;
}) {
  const style = {
    '--preview-ring': cssColour(SIDE_COLOURS[side]),
    '--preview-body': cssColour('tokenBody'),
    '--preview-text': cssColour('tokenText'),
    '--preview-edge': cssColour('tokenEdge'),
  };
  return (
    <div
      class="token-preview"
      aria-hidden="true"
      style={style}
      data-side={side}
      data-hidden={hidden ? 'true' : undefined}
    >
      {([...label][0] as string).toUpperCase()}
    </div>
  );
}

const place = (x: number, y: number): string => `columna ${x + 1}, fila ${y + 1}`;

const DEFAULT_CLUE: Pick<Clue, 'sense' | 'feet'> = { sense: 'sight', feet: DEFAULT_CLUE_FEET };

/**
 * The words a trap or a secret gives to whoever finds it, the sense that catches them and how far from the zone it
 * does. Without words there is no clue, so the sense and the distance wait, and are used when the words come.
 */
function ClueFields({
  map,
  zone,
  onApply,
  onRefusal,
}: {
  map: GridMap;
  zone: Zone;
  onApply(map: GridMap): void;
  onRefusal(refusal: Refusal): void;
}) {
  const [waiting, setWaiting] = useState(DEFAULT_CLUE);
  useEffect(() => setWaiting(DEFAULT_CLUE), [zone.id]);
  const { clue } = zone;
  const sense = clue?.sense ?? waiting.sense;
  const feet = clue?.feet ?? waiting.feet;
  const write = (next: Clue | null): Refusal => {
    const changed = setZoneClue(map, zone.id, next);
    if (changed === map) {
      const wanted = next === null ? clue !== undefined : !sameClue(clue, next);
      const refusal = wanted ? ZONE_REFUSAL : null;
      onRefusal(refusal);
      return refusal;
    }
    onRefusal(null);
    onApply(changed);
    return null;
  };
  const change = (patch: Partial<Pick<Clue, 'sense' | 'feet'>>): Refusal => {
    if (clue === undefined) {
      setWaiting({ sense, feet, ...patch });
      return null;
    }
    return write({ ...clue, ...patch });
  };
  return (
    <>
      <h3 class="inspector-subhead">Pista al notarlo</h3>
      <TextField
        label="Palabras (vacío si no dice nada)"
        value={clue?.text ?? ''}
        max={MAX_CLUE_LENGTH}
        optional
        onCommit={(text) => write(text.trim() === '' ? null : { text: text.trim(), sense, feet })}
      />
      <Segmented<ClueSense>
        label="Se nota con"
        value={sense}
        options={CLUE_SENSES.map((value) => ({ value, label: CLUE_SENSE_LABELS[value] }))}
        onCommit={(next) => change({ sense: next })}
      />
      <p class="tool-hint">{CLUE_SENSE_HELP[sense]}</p>
      <NumberField
        label={`Distancia (${distanceUnitName(EDITOR_DISTANCE_UNIT)})`}
        value={feet}
        min={MIN_CLUE_FEET}
        max={MAX_CLUE_FEET}
        step={distanceStep(EDITOR_DISTANCE_UNIT)}
        codec={distances(EDITOR_DISTANCE_UNIT)}
        onCommit={(next) => change({ feet: next as number })}
      />
      <p class="tool-hint">{clueReachText(feet, map.cellFeet, EDITOR_DISTANCE_UNIT)}</p>
    </>
  );
}

/**
 * What happens to a creature of the party that walks into a trap: the saving throw it asks for, the damage and the
 * condition of a failed one, and whether it sets itself again. A trap with nothing here is only noticed.
 */
function TrapFields({
  map,
  zone,
  onApply,
  onRefusal,
}: {
  map: GridMap;
  zone: Zone;
  onApply(map: GridMap): void;
  onRefusal(refusal: Refusal): void;
}) {
  const { trap } = zone;
  const write = (changed: GridMap, wanted: boolean): Refusal => {
    if (changed === map) {
      const refusal = wanted ? ZONE_REFUSAL : null;
      onRefusal(refusal);
      return refusal;
    }
    onRefusal(null);
    onApply(changed);
    return null;
  };
  const change = (patch: Partial<Trap>): Refusal =>
    write(setZoneTrap(map, zone.id, { ...(trap as Trap), ...patch }), true);
  const choose = (choice: string): Refusal => {
    if (choice === NO_TRAP_CHOICE)
      return write(setZoneTrap(map, zone.id, null), trap !== undefined);
    const srd = srdTrapById(choice);
    return write(
      srd ? applySrdTrap(map, zone.id, srd) : setZoneTrap(map, zone.id, DEFAULT_TRAP),
      true,
    );
  };
  return (
    <>
      <h3 class="inspector-subhead">Al pisarla</h3>
      <SelectField<string>
        label="Qué pasa"
        value={trapChoice(trap)}
        options={[
          { value: NO_TRAP_CHOICE, label: 'Nada: solo se nota' },
          ...SRD_TRAPS.map(({ id, name }) => ({ value: id, label: `${name} (SRD)` })),
          { value: CUSTOM_TRAP_CHOICE, label: 'A medida' },
        ]}
        onCommit={choose}
      />
      {trap ? (
        <>
          <SelectField<TrapAbility>
            label="Salvación"
            value={trap.abilityId}
            options={TRAP_ABILITY_OPTIONS}
            onCommit={(abilityId) => change({ abilityId })}
          />
          <NumberField
            label="CD de la salvación"
            value={trap.dc}
            min={MIN_DC}
            max={MAX_DC}
            onCommit={(dc) => change({ dc: dc as number })}
          />
          <TextField
            label="Daño (vacío si no hace)"
            value={trap.damage ?? ''}
            max={MAX_TRAP_DAMAGE_LENGTH}
            optional
            onCommit={(text) =>
              change(
                text.trim() === ''
                  ? { damage: null, damageTypeId: null }
                  : {
                      damage: text.trim(),
                      damageTypeId: trap.damageTypeId ?? DEFAULT_TRAP.damageTypeId,
                    },
              )
            }
          />
          {trap.damage === null ? null : (
            <>
              <SelectField<string>
                label="Tipo de daño"
                value={trap.damageTypeId as string}
                options={TRAP_DAMAGE_TYPES}
                onCommit={(damageTypeId) => change({ damageTypeId })}
              />
              <label class="check-inline">
                <input
                  type="checkbox"
                  checked={trap.halfOnSuccess}
                  onChange={(event) => change({ halfOnSuccess: event.currentTarget.checked })}
                />
                La mitad del daño si la supera
              </label>
            </>
          )}
          <SelectField<string>
            label="Condición si falla"
            value={trap.conditionId ?? ''}
            options={[
              { value: '', label: 'Ninguna' },
              ...CONDITION_IDS.map(({ id, name }) => ({ value: id, label: name })),
            ]}
            onCommit={(id) => change({ conditionId: id === '' ? null : id })}
          />
          <label class="check-inline">
            <input
              type="checkbox"
              checked={trap.rearms}
              onChange={(event) => change({ rearms: event.currentTarget.checked })}
            />
            Se rearma sola
          </label>
          <p class="tool-hint">
            Salta una vez cuando una ficha del grupo entra en la zona, y la ficha se queda donde
            pisó. Hasta que salta, la mesa solo sabe de ella si alguien la nota.
          </p>
        </>
      ) : null}
    </>
  );
}

function ZoneForm({ map, id, onApply }: { map: GridMap; id: string; onApply(map: GridMap): void }) {
  const { compendium } = useServices();
  // The compendium serves the skills of the rules in force (the SRD 5.2 for now), so a house-rules
  // profile only has to be what the compendium reads from; the zone keeps the skill's id, not its name.
  const { state, retry } = useLoad(() => compendium.skills(), [compendium]);
  const [notice, setNotice] = useState<Refusal>(null);
  useEffect(() => setNotice(null), [id]);
  const zone = map.zones.find((z) => z.id === id);
  if (!zone) return null;
  const skills = state.status === 'ready' ? state.data : [];
  const skillOptions = [
    { value: '', label: 'Ninguna' },
    ...skills.map((skill) => ({ value: skill.id, label: skill.name })),
  ];
  if (zone.skillId !== null && !skills.some((skill) => skill.id === zone.skillId)) {
    skillOptions.push({ value: zone.skillId, label: zone.skillId });
  }
  const apply = (patch: Parameters<typeof updateZone>[2]): Refusal => {
    const refusal = attempt(
      map,
      zone,
      patch,
      (m, p) => updateZone(m, id, p),
      onApply,
      ZONE_REFUSAL,
    );
    setNotice(refusal);
    return refusal;
  };
  return (
    <>
      <SelectField<ZoneKind>
        label="Tipo"
        value={zone.kind}
        options={ZONE_KINDS.map((kind) => ({ value: kind, label: ZONE_KIND_LABELS[kind] }))}
        onCommit={(kind) => apply({ kind })}
      />
      <TextField
        label="Nombre"
        focusTarget="zone-name"
        value={zone.name}
        max={MAX_ZONE_NAME_LENGTH}
        onCommit={(name) => apply({ name })}
      />
      <NumberField
        label="CD (vacío si no pide tirada)"
        value={zone.dc}
        min={MIN_DC}
        max={MAX_DC}
        optional
        onCommit={(dc) => apply({ dc })}
      />
      <SelectField<string>
        label="Habilidad pasiva"
        value={zone.skillId ?? ''}
        options={skillOptions}
        onCommit={(skillId) => apply({ skillId: skillId === '' ? null : skillId })}
      />
      {CLUE_ZONE_KINDS.includes(zone.kind) ? (
        <ClueFields map={map} zone={zone} onApply={onApply} onRefusal={setNotice} />
      ) : null}
      {TRAP_ZONE_KINDS.includes(zone.kind) ? (
        <TrapFields map={map} zone={zone} onApply={onApply} onRefusal={setNotice} />
      ) : null}
      {state.status === 'failed' ? (
        <p class="map-notice" role="alert">
          {LOAD_ERROR}{' '}
          <button type="button" class="tool" onClick={retry}>
            Reintentar
          </button>
        </p>
      ) : null}
      {notice ? (
        <p class="map-notice" role="alert">
          {notice}
        </p>
      ) : null}
      <p class="tool-hint">
        {zone.cells.length} {zone.cells.length === 1 ? 'casilla' : 'casillas'}. Con la herramienta
        Zona se añaden o se quitan.
      </p>
    </>
  );
}

function LightForm({
  map,
  id,
  onApply,
}: {
  map: GridMap;
  id: string;
  onApply(map: GridMap): void;
}) {
  const [notice, setNotice] = useState<Refusal>(null);
  useEffect(() => setNotice(null), [id]);
  const light = map.lights.find((l) => l.id === id);
  if (!light) return null;
  const at = lightCell(map, light);
  const apply = (patch: Parameters<typeof updateLight>[2]): Refusal => {
    const refusal = attempt(
      map,
      light,
      patch,
      (m, p) => updateLight(m, id, p),
      onApply,
      LIGHT_REFUSAL,
    );
    setNotice(refusal);
    return refusal;
  };
  return (
    <>
      <fieldset class="tool-group">
        <legend>Valores de la regla</legend>
        {LIGHT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            class="tool"
            onClick={() =>
              apply({
                brightFeet: preset.brightFeet,
                dimFeet: preset.dimFeet,
                color: preset.color,
                flicker: preset.flicker,
              })
            }
          >
            {lightPresetText(preset, EDITOR_DISTANCE_UNIT)}
          </button>
        ))}
      </fieldset>
      <NumberField
        label={`Luz brillante (${distanceUnitName(EDITOR_DISTANCE_UNIT)})`}
        value={light.brightFeet}
        min={0}
        max={MAX_LIGHT_FEET}
        step={distanceStep(EDITOR_DISTANCE_UNIT)}
        codec={distances(EDITOR_DISTANCE_UNIT)}
        onCommit={(brightFeet) => apply({ brightFeet: brightFeet as number })}
      />
      <NumberField
        label={`Luz tenue (${distanceUnitName(EDITOR_DISTANCE_UNIT)})`}
        value={light.dimFeet}
        min={0}
        max={MAX_LIGHT_FEET}
        step={distanceStep(EDITOR_DISTANCE_UNIT)}
        codec={distances(EDITOR_DISTANCE_UNIT)}
        onCommit={(dimFeet) => apply({ dimFeet: dimFeet as number })}
      />
      <label class="field-inline">
        Color
        <input
          type="color"
          value={light.color}
          onChange={(event) => apply({ color: event.currentTarget.value })}
        />
      </label>
      <SelectField<FlickerKind>
        label="Parpadeo"
        value={light.flicker}
        options={(Object.keys(FLICKER_LABELS) as FlickerKind[]).map((flicker) => ({
          value: flicker,
          label: FLICKER_LABELS[flicker],
        }))}
        onCommit={(flicker) => apply({ flicker })}
      />
      {notice ? (
        <p class="map-notice" role="alert">
          {notice}
        </p>
      ) : null}
      <p class="tool-hint">
        {place(at.x, at.y)}
        {light.tokenId === null ? '' : ', con su ficha'}. Una luz sin radio no alumbra: pon al menos
        uno.
      </p>
    </>
  );
}

function TokenForm({
  map,
  id,
  onApply,
}: {
  map: GridMap;
  id: string;
  onApply(map: GridMap): void;
}) {
  const [notice, setNotice] = useState<Refusal>(null);
  const token = map.tokens.find((t) => t.id === id);
  useEffect(() => setNotice(null), [id]);
  if (!token) return null;
  const apply = (patch: Parameters<typeof updateToken>[2]): Refusal => {
    const refusal = attempt(
      map,
      token,
      patch,
      (m, p) => updateToken(m, id, p),
      onApply,
      TOKEN_REFUSAL,
    );
    setNotice(refusal);
    return refusal;
  };
  const resize = (category: SizeCategory): Refusal => {
    const problem = placementProblem(map, token, FOOTPRINT_OF[category], id);
    if (!problem) return apply({ category });
    const refusal = placementMessage(problem);
    setNotice(refusal);
    return refusal;
  };
  const sides = token.side === 'party' ? TOKEN_SIDES : TOKEN_SIDES.filter((s) => s !== 'party');
  return (
    <>
      <TokenPreview label={token.label} side={token.side} hidden={token.hidden} />
      <TextField
        label="Nombre"
        value={token.label}
        max={MAX_LABEL_LENGTH}
        onCommit={(label) => apply({ label })}
      />
      <Segmented<TokenSide>
        label="Bando"
        value={token.side}
        options={sides.map((side) => ({ value: side, label: SIDE_LABELS[side] }))}
        onCommit={(side) => apply({ side })}
      />
      <Segmented<SizeCategory>
        label="Tamaño"
        value={token.category}
        options={SIZE_CATEGORIES.map((category) => ({
          value: category,
          label: CATEGORY_LABELS[category],
          detail: `${FOOTPRINT_OF[category]}×${FOOTPRINT_OF[category]}`,
        }))}
        onCommit={resize}
      />
      <label class="check-inline">
        <input
          type="checkbox"
          checked={token.hidden}
          onChange={(event) => apply({ hidden: event.currentTarget.checked })}
        />
        Oculta para el grupo
      </label>
      {notice ? (
        <p class="map-notice" role="alert">
          {notice}
        </p>
      ) : null}
      <p class="tool-hint">{place(token.x, token.y)}. Arrástrala con la herramienta Elegir.</p>
    </>
  );
}

function PropForm({ map, id, onApply }: { map: GridMap; id: string; onApply(map: GridMap): void }) {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => setNotice(null), [id]);
  const prop = propsOf(map).find((placed) => placed.id === id);
  if (!prop) return null;
  const definition = propById(prop.propId) as PropDefinition;
  const turn = () => {
    const turned = rotateProp(map, id);
    setNotice(
      turned === map ? 'Girado no cabe: se saldría del plano o pisaría otro objeto.' : null,
    );
    if (turned !== map) onApply(turned);
  };
  const { width, height } = turnedSize(definition, prop.rotation);
  return (
    <>
      <p class="tool-hint">
        <strong>{definition.name}</strong>, {propSizeText({ width, height })}, girado{' '}
        {prop.rotation}
        °.
      </p>
      <p class="tool-hint">{propRulesText(definition)}</p>
      <button type="button" class="tool" onClick={turn}>
        Girar
      </button>
      {notice ? (
        <p class="map-notice" role="alert">
          {notice}
        </p>
      ) : null}
      <p class="tool-hint">{place(prop.x, prop.y)}. Arrástralo con la herramienta Elegir.</p>
    </>
  );
}

const TITLES = { zone: 'Zona', light: 'Luz', token: 'Ficha', prop: 'Objeto' } as const;

const DELETE_QUESTIONS = {
  zone: '¿Borrar esta zona? Se puede deshacer.',
  light: '¿Borrar esta luz? Se puede deshacer.',
  token: '¿Borrar esta ficha? Se puede deshacer.',
  prop: '¿Borrar este objeto? Se puede deshacer.',
} as const;

/**
 * The panel of what is selected: a column beside the map on wide screens and a sheet over its bottom
 * edge on small ones. Every field is a real, labelled control; deleting asks first.
 */
export function Inspector({ map, selection, onApply, onClose }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [folded, setFolded] = useState(false);
  const picked = selection ? `${selection.type}:${selection.id}` : null;
  useEffect(() => {
    setConfirming(false);
    setFolded(false);
  }, [picked]);
  const remove = (target: Selection) => {
    onApply(removeSelection(map, target));
    onClose();
  };
  return (
    <aside
      class="inspector"
      aria-label="Inspector"
      data-empty={selection ? undefined : 'true'}
      data-folded={folded ? 'true' : undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && selection && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {selection ? (
        <>
          <div class="inspector-head">
            <h2 tabIndex={-1}>{TITLES[selection.type]}</h2>
            <button
              type="button"
              class="tool inspector-fold"
              aria-expanded={!folded}
              onClick={() => setFolded(!folded)}
            >
              {folded ? 'Desplegar' : 'Plegar'}
            </button>
            <button type="button" class="tool" onClick={onClose}>
              Cerrar
            </button>
          </div>
          <div class="inspector-body">
            {selection.type === 'zone' ? (
              <ZoneForm map={map} id={selection.id} onApply={onApply} />
            ) : selection.type === 'light' ? (
              <LightForm map={map} id={selection.id} onApply={onApply} />
            ) : selection.type === 'prop' ? (
              <PropForm map={map} id={selection.id} onApply={onApply} />
            ) : (
              <TokenForm map={map} id={selection.id} onApply={onApply} />
            )}
          </div>
          {confirming ? (
            <ConfirmBar
              question={DELETE_QUESTIONS[selection.type]}
              confirmLabel="Sí, borrar"
              onConfirm={() => remove(selection)}
              onCancel={() => setConfirming(false)}
            />
          ) : (
            <button type="button" class="tool tool-danger" onClick={() => setConfirming(true)}>
              Borrar
            </button>
          )}
        </>
      ) : (
        <p class="tool-hint">
          Elige una zona, una luz, una ficha o un objeto en el plano para editarlo aquí.
        </p>
      )}
    </aside>
  );
}
