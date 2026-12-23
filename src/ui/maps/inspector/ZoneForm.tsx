import { updateZone } from '../../../application/board/editor/commands/zones';
import { ZONE_KIND_LABELS, ZONE_KINDS } from '../../../application/board/editor/entities';
import { LOAD_ERROR } from '../../../application/compendium/messages';
import {
  CLUE_ZONE_KINDS,
  MAX_DC,
  MAX_ZONE_NAME_LENGTH,
  MIN_DC,
  TRAP_ZONE_KINDS,
  type ZoneKind,
} from '../../../domain/board/GridMap';
import { useLoad } from '../../pages/compendium/useLoad';
import { useServices } from '../../services/ServicesProvider';
import { ClueFields } from './ClueFields';
import { Notice, NumberField, SelectField, TextField } from './fields';
import { TrapFields } from './TrapFields';
import { differs, type FormProps, type Refusal, useEdits } from './useEdits';

export function ZoneForm(props: FormProps) {
  const { map, id } = props;
  const { notice, put } = useEdits(props, 'La zona no acepta eso y sigue como estaba.');
  const { compendium } = useServices();
  // The compendium serves the skills of the rules in force (the SRD 5.2 for now), so a house-rules
  // profile only has to be what the compendium reads from; the zone keeps the skill's id, not its name.
  const { state, retry } = useLoad(() => compendium.skills(), [compendium]);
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
  const apply = (patch: Parameters<typeof updateZone>[2]): Refusal =>
    put(updateZone(map, id, patch), differs(zone, patch));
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
      {CLUE_ZONE_KINDS.includes(zone.kind) ? <ClueFields map={map} zone={zone} put={put} /> : null}
      {TRAP_ZONE_KINDS.includes(zone.kind) ? <TrapFields map={map} zone={zone} put={put} /> : null}
      {state.status === 'failed' ? (
        <p class="map-notice" role="alert">
          {LOAD_ERROR}{' '}
          <button type="button" class="tool" onClick={retry}>
            Reintentar
          </button>
        </p>
      ) : null}
      <Notice text={notice} />
      <p class="tool-hint">
        {zone.cells.length} {zone.cells.length === 1 ? 'casilla' : 'casillas'}. Con la herramienta
        Zona se añaden o se quitan.
      </p>
    </>
  );
}
