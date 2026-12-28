import { applySrdTrap, setZoneTrap } from '../../../application/board/editor/commands/zones';
import { EDITOR_DISTANCE_UNIT } from '../../../application/board/editor/entities';
import {
  CUSTOM_TRAP_CHOICE,
  DEFAULT_TRAP,
  NO_TRAP_CHOICE,
  srdTrapById,
  TRAP_ABILITY_OPTIONS,
  TRAP_DAMAGE_TYPES,
  trapChoice,
} from '../../../application/board/editor/trapHelp';
import { CONDITION_IDS } from '../../../application/board/table/conditionLabels';
import { MAX_AREA_FEET } from '../../../domain/board/areaCells';
import {
  type GridMap,
  MAX_DC,
  MIN_DC,
  type Trap,
  type TrapAbility,
  type Zone,
} from '../../../domain/board/GridMap';
import { KNOWN_TRAPS } from '../../../domain/board/secrets/knownTraps';
import { SRD_TRAPS } from '../../../domain/board/secrets/srdTraps';
import { distanceStep, distanceUnitName } from '../../../domain/campaign/distanceUnit';
import { CheckField, distances, NumberField, SelectField, TextField } from './fields';
import type { Edits, Refusal } from './useEdits';

const MAX_TRAP_DAMAGE_LENGTH = 24;
const MIN_BURST_FEET = 5;

/** A trap with nothing here is only noticed. */
export function TrapFields({ map, zone, put }: { map: GridMap; zone: Zone; put: Edits['put'] }) {
  const { trap } = zone;
  const change = (patch: Partial<Trap>): Refusal =>
    put(setZoneTrap(map, zone.id, { ...(trap as Trap), ...patch }), true);
  const burstBy = (feet: number | null): Refusal => {
    const { burstFeet: _was, ...rest } = trap as Trap;
    return put(
      setZoneTrap(map, zone.id, feet === null ? rest : { ...rest, burstFeet: feet }),
      true,
    );
  };
  const choose = (choice: string): Refusal => {
    if (choice === NO_TRAP_CHOICE) return put(setZoneTrap(map, zone.id, null), trap !== undefined);
    const srd = srdTrapById(choice);
    return put(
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
          ...KNOWN_TRAPS.map((known) => ({
            value: known.id,
            label: SRD_TRAPS.includes(known) ? `${known.name} (SRD)` : known.name,
          })),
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
              <CheckField
                label="La mitad del daño si la supera"
                checked={trap.halfOnSuccess}
                onCommit={(halfOnSuccess) => change({ halfOnSuccess })}
              />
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
          <NumberField
            label={`Estalla alrededor (${distanceUnitName(EDITOR_DISTANCE_UNIT)}, vacío si no)`}
            value={trap.burstFeet ?? null}
            min={MIN_BURST_FEET}
            max={MAX_AREA_FEET}
            step={distanceStep(EDITOR_DISTANCE_UNIT)}
            optional
            codec={distances(EDITOR_DISTANCE_UNIT)}
            onCommit={burstBy}
          />
          <CheckField
            label="Se rearma sola"
            checked={trap.rearms}
            onCommit={(rearms) => change({ rearms })}
          />
          <p class="tool-hint">
            Salta una vez cuando una ficha del grupo entra en la zona, y la ficha se queda donde
            pisó. Si estalla, alcanza también a quien tenga cerca, menos a quien proteja un muro o
            una puerta cerrada. Hasta que salta, la mesa solo sabe de ella si alguien la nota.
          </p>
        </>
      ) : null}
    </>
  );
}
