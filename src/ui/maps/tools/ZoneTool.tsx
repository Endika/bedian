import { ZONE_KIND_LABELS, ZONE_KINDS } from '../../../application/board/editor/entities';
import type { ToolSettings } from '../../../application/board/editor/tools';

type Props = {
  settings: ToolSettings;
  /** The name of the zone that painting adds to, or null when the next stroke starts a new one. */
  active: string | null;
  onChange(settings: ToolSettings): void;
  onNewZone(): void;
};

export function ZoneTool({ settings, active, onChange, onNewZone }: Props) {
  return (
    <>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Tipo de zona nueva</legend>
        {ZONE_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            class="tool"
            aria-pressed={settings.zoneKind === kind}
            onClick={() => onChange({ ...settings, zoneKind: kind })}
          >
            {ZONE_KIND_LABELS[kind]}
          </button>
        ))}
      </fieldset>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Modo de la zona</legend>
        <button
          type="button"
          class="tool"
          aria-pressed={settings.zoneMode === 'paint'}
          onClick={() => onChange({ ...settings, zoneMode: 'paint' })}
        >
          Pintar casillas
        </button>
        <button
          type="button"
          class="tool"
          aria-pressed={settings.zoneMode === 'erase'}
          onClick={() => onChange({ ...settings, zoneMode: 'erase' })}
        >
          Quitar casillas
        </button>
        <button type="button" class="tool" onClick={onNewZone}>
          Zona nueva
        </button>
      </fieldset>
      <p class="tool-hint">
        {active
          ? `Se pinta sobre «${active}». Pulsa «Zona nueva» para empezar otra.`
          : 'Arrastra para pintar casillas: nace una zona nueva del tipo elegido.'}
      </p>
    </>
  );
}
