import type { EditorAction } from '../../../application/campaign/dossier/dossierEditor';
import type { PlaceUse } from '../../../application/campaign/dossier/dossierItemCard';
import type { DossierPlace } from '../../../domain/campaign/dossier/Dossier';
import type { DossierIssue } from '../../../domain/campaign/dossier/parseDossier';
import { PlaceMap } from './PlaceMap';
import { fieldIssue, type LiveErrors, TextField } from './SectionEditor';
import { fieldId, SECTIONS } from './sections';
import { Townsfolk } from './Townsfolk';

const PLACE_FIELDS = SECTIONS.find((spec) => spec.key === 'places')!.fields;

type MapProps = Omit<Parameters<typeof PlaceMap>[0], 'place' | 'idKey' | 'name' | 'busy'>;

type Props = {
  place: DossierPlace;
  index: number;
  /** What tells this editor from another of the same place on the page: the place, or the scene and the place. */
  idKey: string;
  name: string;
  busy: boolean;
  issue: DossierIssue | null;
  live: LiveErrors;
  dispatch(action: EditorAction): void;
  map: MapProps;
  /** The names of the people of the story. */
  cast: readonly string[];
  /** Where the place is used, with a way to go there; only the section of places offers it. */
  appearsIn?: { uses: readonly PlaceUse[]; onGo(use: PlaceUse): void } | undefined;
};

/** One place, whichever card it is shown in: its texts and its map; editing it here edits it everywhere. */
export function PlaceEditor({
  place,
  index,
  idKey,
  name,
  busy,
  issue,
  live,
  dispatch,
  map,
  cast,
  appearsIn,
}: Props) {
  return (
    <>
      {appearsIn ? (
        <p class="dossier-uses">
          {appearsIn.uses.length === 0 ? (
            'Ninguna escena ni encuentro usa este lugar todavía.'
          ) : (
            <>
              <span>Aparece en:</span>
              {appearsIn.uses.map((use) => (
                <button
                  key={use.id}
                  type="button"
                  class="dossier-jump"
                  onClick={() => appearsIn.onGo(use)}
                >
                  {use.label}
                </button>
              ))}
            </>
          )}
        </p>
      ) : null}
      {PLACE_FIELDS.map((spec) => (
        <TextField
          key={spec.name}
          id={fieldId(spec.name, idKey)}
          spec={spec}
          value={place[spec.name as 'name' | 'description' | 'secret']}
          readOnly={busy}
          issue={fieldIssue(issue, live, place.id, spec.name, `places[${index}].${spec.name}`)}
          onBlur={() => live.touch(place.id, spec.name)}
          onInput={(value) =>
            dispatch({
              type: 'edit',
              section: 'places',
              id: place.id,
              field: spec.name,
              value,
            })
          }
        />
      ))}
      <PlaceMap {...map} place={place} idKey={idKey} name={name} busy={busy} />
      <Townsfolk campaignId={map.campaignId} place={place} cast={cast} name={name} />
    </>
  );
}
