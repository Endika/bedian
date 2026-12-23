import type { ComponentChildren, Ref } from 'preact';
import { useRoute } from 'preact-iso';
import { editorBack } from '../../../application/navigation/dossierReturn';
import { PageHeader } from '../../layout/PageHeader';
import { EditorIcon } from '../icons';
import { PROPERTIES_ID } from './MapProperties';
import type { useMapSave } from './useMapSave';

/** The panels that float over the plan from the buttons of the top bar. */
export type Panel = 'properties' | 'help';

export const SHORTCUTS_ID = 'map-shortcuts';

type Props = {
  title: string;
  save: ReturnType<typeof useMapSave>;
  panel: Panel | null;
  propertiesButton: Ref<HTMLButtonElement>;
  helpButton: Ref<HTMLButtonElement>;
  onPanel(panel: Panel): void;
  onDiscard(): void;
  /** What goes in the middle: the history and the zoom. */
  children: ComponentChildren;
};

export function EditorTopBar({
  title,
  save,
  panel,
  propertiesButton,
  helpButton,
  onPanel,
  onDiscard,
  children,
}: Props) {
  const back = editorBack(useRoute().query);
  const { dirty } = save;
  return (
    <div class="map-topbar">
      <div class="map-title">
        <a class="map-back" href={back.href}>
          <EditorIcon name="back" size={18} />
          {back.label}
        </a>
        <PageHeader title={title} />
        <p class="map-state" role="status" data-dirty={dirty ? 'true' : undefined}>
          {dirty ? 'Cambios sin guardar' : 'Todo guardado'}
        </p>
      </div>
      <div class="map-topbar-centre">{children}</div>
      <div class="map-topbar-end">
        <button
          type="button"
          class="icon-button"
          ref={propertiesButton}
          aria-label="Propiedades del mapa"
          aria-expanded={panel === 'properties'}
          aria-controls={panel === 'properties' ? PROPERTIES_ID : undefined}
          data-tip="Tamaño, niebla y fondo"
          onClick={() => onPanel('properties')}
        >
          <EditorIcon name="properties" />
        </button>
        <button
          type="button"
          class="icon-button"
          ref={helpButton}
          aria-label="Atajos de teclado"
          aria-keyshortcuts="?"
          aria-expanded={panel === 'help'}
          aria-controls={panel === 'help' ? SHORTCUTS_ID : undefined}
          data-tip="Atajos · ?"
          onClick={() => onPanel('help')}
        >
          <EditorIcon name="help" />
        </button>
        <div class="map-editor-save">
          {dirty && save.stored ? (
            <button type="button" class="tool" onClick={onDiscard}>
              Descartar cambios
            </button>
          ) : null}
          <button
            type="button"
            class={dirty ? 'tool tool-primary' : 'tool tool-quiet'}
            aria-disabled={!dirty || save.saving ? 'true' : undefined}
            onClick={save.save}
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
