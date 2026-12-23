import type { ComponentChildren } from 'preact';
import type { DossierPlace, DossierScene } from '../../../domain/campaign/dossier/Dossier';
import { type Desk, newId } from './desk';
import { placeLabel } from './LinkFields';
import { openEncounterId, PlaceEncounters } from './PlaceEncounters';
import { castCheckId, SceneCast } from './SceneCast';
import { pickId, ScenePlaces } from './ScenePlaces';
import { cardId, fieldId, sceneKey } from './sections';

type Props = {
  desk: Desk;
  scene: DossierScene;
  /** The place whose card starts open. */
  shown: string | null;
  renderPlace(place: DossierPlace, index: number, name: string, idKey: string): ComponentChildren;
};

/** Where a scene happens, with the encounters of each place, and who and what appears in it. */
export function SceneLinks({ desk, scene, shown, renderPlace }: Props) {
  const { draft, busy, change, announce, focusOn, go } = desk;
  const nameOf = (place: DossierPlace) => placeLabel(place, draft.places.indexOf(place));

  const createEncounter = (place: DossierPlace, title: string, notes: string) => {
    const id = newId();
    change({ type: 'add', section: 'encounters', id });
    change({ type: 'edit', section: 'encounters', id, field: 'title', value: title });
    change({ type: 'edit', section: 'encounters', id, field: 'notes', value: notes });
    change({ type: 'set-place', id, placeId: place.id });
    announce(`Se ha creado el encuentro ${title} en ${nameOf(place)}.`);
    focusOn(openEncounterId(sceneKey(scene.id, place.id), id));
  };

  const createPlace = (name: string, description: string) => {
    const placeId = newId();
    change({ type: 'add-place-to-scene', id: scene.id, placeId, name, description });
    announce(`Se ha creado el lugar ${name} y se ha añadido a la escena.`);
    focusOn(fieldId('name', sceneKey(scene.id, placeId)));
    return placeId;
  };

  const togglePlace = (place: DossierPlace) =>
    change({ type: 'toggle-scene-place', id: scene.id, placeId: place.id });

  const createNpc = (name: string, role: string) => {
    const id = newId();
    change({ type: 'add', section: 'npcs', id });
    change({ type: 'edit', section: 'npcs', id, field: 'name', value: name });
    change({ type: 'edit', section: 'npcs', id, field: 'role', value: role });
    change({ type: 'toggle-scene-cast', id: scene.id, section: 'npcs', itemId: id });
    announce(`Se ha creado el PNJ ${name} y aparece en la escena.`);
    focusOn(castCheckId(scene.id, id));
  };

  return (
    <>
      <ScenePlaces
        scene={scene}
        places={draft.places}
        busy={busy}
        shown={shown}
        renderPlace={(place, index) => {
          const idKey = sceneKey(scene.id, place.id);
          const name = `Lugar ${index + 1}: ${place.name.trim() || 'sin nombre'}`;
          return (
            <>
              {renderPlace(place, index, name, idKey)}
              <PlaceEncounters
                placeId={place.id}
                idKey={idKey}
                encounters={draft.encounters}
                busy={busy}
                onOpen={(id) => go('encounters', cardId(id), { section: 'encounters', id })}
                onCreate={(title, notes) => createEncounter(place, title, notes)}
              />
            </>
          );
        }}
        onPick={(place) => {
          togglePlace(place);
          announce(`Se ha añadido ${nameOf(place)} a la escena.`);
          focusOn(fieldId('name', sceneKey(scene.id, place.id)));
        }}
        onCreate={createPlace}
        onUnlink={(place) => {
          togglePlace(place);
          announce(`Se ha quitado ${nameOf(place)} de la escena. El lugar sigue en el dosier.`);
          focusOn(pickId(scene.id));
        }}
      />
      <SceneCast
        scene={scene}
        dossier={draft}
        busy={busy}
        onToggle={(section, itemId) =>
          change({ type: 'toggle-scene-cast', id: scene.id, section, itemId })
        }
        onCreateNpc={createNpc}
      />
    </>
  );
}
