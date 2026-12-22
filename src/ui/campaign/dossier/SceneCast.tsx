import { useEffect, useState } from 'preact/hooks';
import { CAST_FIELDS, type CastSection } from '../../../application/campaign/dossier/dossierEditor';
import type { Dossier, DossierScene } from '../../../domain/campaign/dossier/Dossier';
import { DOSSIER_SECTIONS, MAX_LINKED } from '../../../domain/campaign/dossier/parseDossier';
import { NewSceneItem } from './NewSceneItem';

const TEXTS = {
  npcs: { legend: 'PNJ', unnamed: 'PNJ sin nombre', none: 'Aún no hay PNJ en el dosier.' },
  treasures: {
    legend: 'Tesoros',
    unnamed: 'Tesoro sin nombre',
    none: 'Aún no hay tesoros: añádelos en la sección Tesoros.',
  },
} as const satisfies Record<CastSection, object>;

const newNpcId = (sceneId: string): string => `dossier-scene-new-npc-${sceneId}`;

export const castCheckId = (sceneId: string, itemId: string): string =>
  `dossier-scene-cast-${sceneId}-${itemId}`;

type Props = {
  scene: DossierScene;
  dossier: Dossier;
  busy: boolean;
  onToggle(section: CastSection, itemId: string): void;
  onCreateNpc(name: string, role: string): void;
};

/** Who and what appears in a scene: the people and the treasures of the dossier to tick, and a way to make a new person. */
export function SceneCast({ scene, dossier, busy, onToggle, onCreateNpc }: Props) {
  const [creating, setCreating] = useState(false);
  const [giveBack, setGiveBack] = useState(false);
  useEffect(() => {
    if (!giveBack) return;
    setGiveBack(false);
    document.getElementById(newNpcId(scene.id))?.focus();
  }, [giveBack, scene.id]);

  const checks = (section: CastSection) => {
    const { legend, unnamed, none } = TEXTS[section];
    const linked = scene[CAST_FIELDS[section]];
    const full = linked.length >= MAX_LINKED;
    return (
      <fieldset class="dossier-cast">
        <legend>{legend}</legend>
        {dossier[section].length === 0 ? (
          <p class="form-note">{none}</p>
        ) : (
          <ul class="dossier-checks">
            {dossier[section].map((item) => {
              const checked = linked.includes(item.id);
              return (
                <li key={item.id}>
                  <label class="check-inline">
                    <input
                      id={castCheckId(scene.id, item.id)}
                      type="checkbox"
                      checked={checked}
                      disabled={busy || (full && !checked)}
                      onChange={() => onToggle(section, item.id)}
                    />
                    {item.name.trim() || unnamed}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {full ? (
          <p class="form-note">Esta escena ya tiene {MAX_LINKED}: quita alguno para añadir otro.</p>
        ) : null}
      </fieldset>
    );
  };

  const noRoom =
    scene.npcIds.length >= MAX_LINKED || dossier.npcs.length >= DOSSIER_SECTIONS.npcs.max;

  return (
    <fieldset class="dossier-links">
      <legend>Quién y qué aparece</legend>
      {checks('npcs')}
      {noRoom ? null : creating ? (
        <NewSceneItem
          idKey={newNpcId(scene.id)}
          noun="PNJ"
          name={DOSSIER_SECTIONS.npcs.fields.name}
          detail={{ label: 'Papel', ...DOSSIER_SECTIONS.npcs.fields.role }}
          onCancel={() => {
            setCreating(false);
            setGiveBack(true);
          }}
          onCreate={(name, role) => {
            setCreating(false);
            onCreateNpc(name, role);
          }}
        />
      ) : (
        <div class="dossier-actions">
          <button
            id={newNpcId(scene.id)}
            type="button"
            class="button button-quiet"
            disabled={busy}
            aria-expanded="false"
            onClick={() => setCreating(true)}
          >
            Nuevo PNJ
          </button>
        </div>
      )}
      {checks('treasures')}
    </fieldset>
  );
}
