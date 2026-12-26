import type { ItemSection } from '../../../application/campaign/dossier/dossierEditor';
import { itemMetas, placeUses } from '../../../application/campaign/dossier/dossierItemCard';
import type { dossierStatus } from '../../../application/campaign/dossier/dossierStatus';
import type {
  DossierEncounter,
  DossierPlace,
  DossierScene,
} from '../../../domain/campaign/dossier/Dossier';
import type { Desk } from './desk';
import { EncounterLinks } from './EncounterLinks';
import type { Bestiary } from './LinkFields';
import { PlaceEditor } from './PlaceEditor';
import { PortraitField } from './PortraitField';
import { SceneLinks } from './SceneLinks';
import { SectionEditor } from './SectionEditor';
import { cardId, SECTIONS } from './sections';
import type { useDossierNavigation } from './useDossierNavigation';
import type { useItemEdits } from './useItemEdits';
import type { usePlaceMaps } from './usePlaceMaps';

type Props = {
  desk: Desk;
  progress: ReturnType<typeof dossierStatus>;
  navigation: ReturnType<typeof useDossierNavigation>;
  items: ReturnType<typeof useItemEdits>;
  mapOf: ReturnType<typeof usePlaceMaps>['mapOf'];
  bestiary: Bestiary;
};

/** The scenes, the places and the rest of the items of the dossier, each with what is its own besides its texts. */
export function DossierSections({ desk, progress, navigation, items, mapOf, bestiary }: Props) {
  const { draft, busy, issue, live, change, go } = desk;

  const placeEditor = (place: DossierPlace, index: number, name: string, idKey: string) => (
    <PlaceEditor
      place={place}
      index={index}
      idKey={idKey}
      name={name}
      busy={busy}
      issue={issue}
      live={live}
      dispatch={change}
      appearsIn={
        idKey === place.id
          ? {
              uses: placeUses(draft, place.id),
              onGo: (use) => go(use.section, cardId(use.id), use),
            }
          : undefined
      }
      map={mapOf(place, idKey, change)}
      cast={draft.npcs.map((npc) => npc.name)}
    />
  );

  const beforeField = (section: ItemSection, name: string, id: string) =>
    section === 'encounters' && name === 'foes' ? (
      <EncounterLinks
        desk={desk}
        encounter={draft.encounters.find((item) => item.id === id) as DossierEncounter}
        lacksPlace={progress.items.encounters.some(
          (item) => item.id === id && item.warnings.length > 0,
        )}
        bestiary={bestiary}
      />
    ) : null;

  const faceOf = (id: string) => (
    <PortraitField
      value={draft.npcs.find((npc) => npc.id === id)?.portrait ?? null}
      onChange={(portrait) => change({ type: 'set-portrait', id, portrait })}
    />
  );

  const afterFields = (section: ItemSection, id: string) => {
    if (section === 'npcs') return faceOf(id);
    return section === 'scenes' ? (
      <SceneLinks
        desk={desk}
        scene={draft.scenes.find((item) => item.id === id) as DossierScene}
        shown={navigation.returned}
        renderPlace={placeEditor}
      />
    ) : null;
  };

  return (
    <div class="dossier-sections">
      {SECTIONS.map((spec) => {
        const { key } = spec;
        return (
          <SectionEditor
            key={key}
            spec={spec}
            items={draft[key]}
            open={navigation.current === key}
            status={progress.sections[key]}
            itemStatuses={progress.items[key]}
            metas={itemMetas(draft, key)}
            openId={navigation.openCards[key] ?? null}
            onOpenItem={(id) => navigation.openCard(key, id)}
            busy={busy}
            issue={issue}
            live={live}
            onToggle={(shown) => navigation.toggle(key, shown)}
            dispatch={change}
            onAdd={() => items.add(key)}
            onRemove={(id, index) => items.remove(key, id, index)}
            onMove={(id, by, index) => items.move(key, id, by, index)}
            beforeField={(name, item) => beforeField(key, name, item.id)}
            fieldsOf={(item, name, index) =>
              key === 'places'
                ? placeEditor(draft.places[index] as DossierPlace, index, name, item.id)
                : null
            }
            afterFields={(item) => afterFields(key, item.id)}
          />
        );
      })}
    </div>
  );
}
