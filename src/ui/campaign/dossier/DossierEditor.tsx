import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { completionMessage } from '../../../application/campaign/dossier/completionMessages';
import {
  type EditorAction,
  editorReducer,
  emptyDossier,
  type ItemSection,
  isDirty,
  startEditing,
} from '../../../application/campaign/dossier/dossierEditor';
import { itemMetas, placeUses } from '../../../application/campaign/dossier/dossierItemCard';
import { dossierStatus } from '../../../application/campaign/dossier/dossierStatus';
import {
  linkedNotice,
  openedCleanedNotice,
  removePlaceQuestion,
  skippedNotice,
} from '../../../application/campaign/dossier/linkMessages';
import { mergeCompletion } from '../../../application/campaign/dossier/mergeCompletion';
import { creaturesOrNone } from '../../../application/campaign/dossier/openDossier';
import { SAVE_WAITS_FOR_MAP_MESSAGE } from '../../../application/campaign/dossier/placeMapMessages';
import { monsterListing } from '../../../application/compendium/listings';
import type {
  Dossier,
  DossierEncounter,
  DossierPlace,
  DossierScene,
} from '../../../domain/campaign/dossier/Dossier';
import {
  type LinkedDossier,
  linkFoes,
  linkLegacyDossier,
} from '../../../domain/campaign/dossier/linkLegacyDossier';
import type { CatalogEntry } from '../../../domain/catalog/CatalogEntry';
import { ConfirmBar } from '../../maps/ConfirmBar';
import { useLoad } from '../../pages/compendium/useLoad';
import { useServices } from '../../services/ServicesProvider';
import { CompleteWithAi } from './CompleteWithAi';
import { DossierIndex } from './DossierIndex';
import { DossierStart } from './DossierStart';
import type { Desk } from './desk';
import { EncounterLinks } from './EncounterLinks';
import type { Bestiary } from './LinkFields';
import { PlaceEditor } from './PlaceEditor';
import { PortraitField } from './PortraitField';
import { SaveBar } from './SaveBar';
import { SceneLinks } from './SceneLinks';
import { fieldIssue, SectionEditor, TextField } from './SectionEditor';
import { cardId, fieldId, GENERAL_FIELDS, SECTIONS } from './sections';
import { useDossierNavigation } from './useDossierNavigation';
import { useDossierSave } from './useDossierSave';
import { useItemEdits } from './useItemEdits';
import { useKeptDraft } from './useKeptDraft';
import { usePlaceMaps } from './usePlaceMaps';
import { useScrollFocusedFieldClear, useStickyOffsets } from './useStickyOffsets';
import '../../maps/maps.css';
import './dossier.css';
import '../../auth/forms.css';

const UNREADABLE_MESSAGE =
  'El dosier guardado está dañado y no se puede abrir. Si guardas, lo sustituyes por uno nuevo.';
const RECOVER_QUESTION =
  'Tienes cambios sin guardar de la última vez que abriste el dosier. ¿Quieres recuperarlos?';
const CONFLICT_QUESTION =
  'Alguien ha guardado el dosier mientras lo editabas. Si te quedas con la guardada, pierdes lo que has escrito aquí; si sobrescribes con tu versión, se pierde lo que guardó la otra persona. ¿Qué versión se queda?';

type Props = {
  campaignId: string;
  userId: string;
  stored: Dossier | null;
  /** What the form starts with: `stored`, linked as far as its texts allow. */
  opened: Dossier | null;
  /** The paths of the links `opened` has that `stored` has not. */
  linked: readonly string[];
  /** Why a dossier that could have been linked was not. */
  linkSkipped: LinkedDossier['skipped'];
  /** The paths of the links to places that were gone and were taken out of `stored` on reading. */
  cleaned: readonly string[];
  version: number;
  /** What is stored cannot be read: the form starts empty and saving replaces it. */
  unreadable: boolean;
  /** Reads the dossier again, dropping what is on the screen. */
  reload(): void;
  /** The place editor to open, by its key, for who comes back from its map. */
  returnTo: string | undefined;
  /** Puts the focus on the title of the page. */
  focusTitle(): void;
};

const TITLE_ID = fieldId('title');

/** The creatures of the compendium, to pick the foes of an encounter. */
function useBestiary(): Bestiary {
  const { compendium } = useServices();
  const { state, retry } = useLoad(
    async () => monsterListing(await compendium.monsters()).entries,
    [compendium],
  );
  if (state.status === 'ready') return { status: 'ready', monsters: state.data };
  return state.status === 'failed' ? { status: 'failed', retry } : { status: 'loading' };
}

export function DossierEditor({
  campaignId,
  userId,
  stored,
  opened,
  linked,
  linkSkipped,
  cleaned,
  version: firstVersion,
  unreadable,
  reload,
  returnTo,
  focusTitle,
}: Props) {
  const { compendium } = useServices();
  const [state, dispatch] = useReducer(
    editorReducer,
    startEditing(stored ?? emptyDossier(), opened ?? undefined),
  );
  const { draft } = state;
  const dirty = isDirty(state);
  const [version, setVersion] = useState(firstVersion);
  const kept = useKeptDraft({
    campaignId,
    userId,
    opened: opened ?? emptyDossier(),
    draft,
    dirty,
    version,
  });
  const { offered } = kept;
  const [writing, setWriting] = useState(stored !== null || unreadable || offered !== null);
  const [broken, setBroken] = useState(unreadable);
  const [openNotice, setOpenNotice] = useState<string | null>(
    () =>
      linkedNotice(linked) ??
      skippedNotice(linkSkipped) ??
      (opened && openedCleanedNotice(opened, cleaned)),
  );
  const [heard, setHeard] = useState('');
  const [completion, setCompletion] = useState<{ sent: Dossier; completed: Dossier } | null>(null);
  const progress = useMemo(() => dossierStatus(draft), [draft]);
  const bestiary = useBestiary();
  const navigation = useDossierNavigation({ draft, returnTo, asking: offered !== null });
  const { focusOn, go, goToEntry } = navigation;
  const { generation, mapOf } = usePlaceMaps({
    campaignId,
    draft,
    dispatch,
    announce: setHeard,
    focusOn,
  });
  const save = useDossierSave({
    campaignId,
    draft,
    pending: progress.pending,
    version,
    announce: setHeard,
    focusOn,
    goToEntry,
    onSaved(dossier, newVersion) {
      setVersion(newVersion);
      setBroken(false);
      setOpenNotice(null);
      kept.savedAs(dossier);
      dispatch({ type: 'saved', dossier });
    },
  });
  const { saving, issue, live } = save;

  const desk: Desk = {
    draft,
    busy: saving,
    issue,
    live,
    change(action: EditorAction) {
      if (saving) return;
      save.forget();
      setHeard('');
      dispatch(action);
    },
    announce: setHeard,
    focusOn,
    go,
  };
  const { change } = desk;
  const items = useItemEdits(desk, navigation.openCard);
  const waiting = offered !== null || save.conflicting || items.removing !== null;

  const bar = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLElement>(null);
  useStickyOffsets(bar, chips, writing);
  useScrollFocusedFieldClear();

  // It waits for a save under way, which puts what it saved back in the form, and for an open question.
  useEffect(() => {
    if (completion === null || saving || waiting) return;
    const { dossier, ...did } = mergeCompletion(completion.sent, draft, completion.completed);
    setCompletion(null);
    dispatch({ type: 'restore', dossier });
    setHeard(completionMessage(did));
  }, [completion, saving, waiting, draft]);

  const attemptSave = () => {
    if (saving || waiting || !dirty) return;
    if (generation.working !== null) {
      generation.say(SAVE_WAITS_FOR_MAP_MESSAGE);
      return;
    }
    return save.attempt();
  };

  const creatures = () => creaturesOrNone(async () => (await compendium.monsters()).entries);

  /** Puts in the form a dossier that comes from outside, linked by its texts. */
  const load = async (dossier: Dossier, link: typeof linkFoes, message: string) => {
    setWriting(true);
    const result = link(dossier, await creatures());
    setOpenNotice(linkedNotice(result.linked) ?? skippedNotice(result.skipped));
    dispatch({ type: 'restore', dossier: result.dossier });
    setHeard(message);
    focusOn(TITLE_ID);
  };

  const recover = () => {
    const left = offered!;
    kept.settle();
    setOpenNotice(null);
    setWriting(true);
    setVersion(left.baseVersion);
    dispatch({ type: 'restore', dossier: left.dossier });
    focusTitle();
  };

  const discard = () => {
    kept.clear();
    kept.settle();
    focusTitle();
  };

  const placeEditor = (place: DossierPlace, index: number, name: string, idKey: string) => (
    <PlaceEditor
      place={place}
      index={index}
      idKey={idKey}
      name={name}
      busy={saving}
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

  if (!writing) {
    return (
      <DossierStart
        campaignId={campaignId}
        focusOn={focusOn}
        onWrite={() => {
          setWriting(true);
          focusOn(TITLE_ID);
        }}
        onPick={(entry: CatalogEntry) =>
          load(
            entry.dossier,
            linkLegacyDossier,
            `Se ha cargado el dosier de ${entry.title}: revísalo y guarda cuando quieras.`,
          )
        }
        onDrafted={(dossier) =>
          load(
            dossier,
            linkFoes,
            'El máster ha preparado el dosier: revísalo y guarda cuando quieras.',
          )
        }
      />
    );
  }

  return (
    <>
      {offered ? (
        <ConfirmBar
          question={RECOVER_QUESTION}
          confirmLabel="Descartarlos"
          cancelLabel="Recuperarlos"
          onConfirm={discard}
          onCancel={recover}
        />
      ) : null}
      {openNotice ? <p class="form-note dossier-open-notice">{openNotice}</p> : null}
      <CompleteWithAi
        campaignId={campaignId}
        inert={waiting}
        draft={draft}
        focusOn={focusOn}
        onCompleted={async (dossier, sent) =>
          setCompletion({ sent, completed: linkFoes(dossier, await creatures()).dossier })
        }
      />
      <div class="dossier-layout">
        <DossierIndex
          status={progress}
          current={navigation.current}
          chips={chips}
          onGo={navigation.jump}
          onNext={navigation.toNext(progress.pending)}
        />
        <form
          class="form dossier"
          noValidate
          aria-busy={saving}
          inert={waiting}
          onSubmit={(event) => {
            event.preventDefault();
            return attemptSave();
          }}
        >
          {broken ? (
            <p class="form-error" role="alert">
              {UNREADABLE_MESSAGE}
            </p>
          ) : null}
          <fieldset class="section dossier-general">
            <legend>Datos generales</legend>
            {GENERAL_FIELDS.map((field) => (
              <TextField
                key={field.name}
                id={fieldId(field.name)}
                spec={field}
                value={draft[field.name]}
                readOnly={saving}
                issue={fieldIssue(issue, live, null, field.name, field.name)}
                onBlur={() => live.touch(null, field.name)}
                onInput={(value) => change({ type: 'edit-general', field: field.name, value })}
              />
            ))}
          </fieldset>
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
                  busy={saving}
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
          <SaveBar
            bar={bar}
            draft={draft}
            pending={progress.pending}
            dirty={dirty}
            draftKept={kept.kept}
            heard={heard}
            save={save}
            maps={generation}
            onSaveAnyway={() => {
              save.acceptWarnings();
              return attemptSave();
            }}
            onGoTo={goToEntry}
          />
        </form>
      </div>
      {save.conflicting ? (
        <ConfirmBar
          question={CONFLICT_QUESTION}
          confirmLabel="Sobrescribir con mi versión"
          cancelLabel="Quedarme con la guardada"
          onConfirm={save.overwrite}
          onCancel={() => {
            kept.clear();
            reload();
          }}
        />
      ) : null}
      {items.removing ? (
        <ConfirmBar
          question={removePlaceQuestion(items.removing)}
          confirmLabel="Quitar el lugar"
          cancelLabel="Conservarlo"
          onConfirm={items.confirmRemoval}
          onCancel={items.cancelRemoval}
        />
      ) : null}
    </>
  );
}
