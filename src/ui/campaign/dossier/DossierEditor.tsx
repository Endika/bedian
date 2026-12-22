import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { UNKNOWN_MESSAGE } from '../../../application/auth/messages';
import { goToPlace } from '../../../application/board/goToPlace';
import { completionMessage } from '../../../application/campaign/dossier/completionMessages';
import { createDossierDraftStore } from '../../../application/campaign/dossier/dossierDraftStore';
import {
  type EditorAction,
  editorReducer,
  emptyDossier,
  type ItemSection,
  isDirty,
  placeLinks,
  startEditing,
} from '../../../application/campaign/dossier/dossierEditor';
import { describeIssue } from '../../../application/campaign/dossier/dossierIssueMessages';
import { itemMetas, placeUses } from '../../../application/campaign/dossier/dossierItemCard';
import { dossierErrorMessage } from '../../../application/campaign/dossier/dossierMessages';
import {
  barCounts,
  firstRequired,
  firstToFix,
  firstWarning,
  liveFieldError,
  requiredKeys,
  touchKey,
  warningLines,
  warningsKey,
} from '../../../application/campaign/dossier/dossierSaveCheck';
import { sizeNotice } from '../../../application/campaign/dossier/dossierSize';
import {
  type DossierPending,
  dossierStatus,
} from '../../../application/campaign/dossier/dossierStatus';
import {
  hasPending,
  nextPending,
  pendingKey,
} from '../../../application/campaign/dossier/dossierSummaryMessages';
import {
  cleanedNotice,
  linkedNotice,
  openedCleanedNotice,
  removePlaceQuestion,
  skippedNotice,
} from '../../../application/campaign/dossier/linkMessages';
import { mergeCompletion } from '../../../application/campaign/dossier/mergeCompletion';
import { creaturesOrNone } from '../../../application/campaign/dossier/openDossier';
import { overwriteDossier } from '../../../application/campaign/dossier/overwriteDossier';
import {
  madeMessage,
  orphanMapMessage,
  pickedMessage,
  SAVE_WAITS_FOR_MAP_MESSAGE,
  UNSAVED_BLOCKS_MESSAGE,
  unlinkedMessage,
} from '../../../application/campaign/dossier/placeMapMessages';
import { placeRequest } from '../../../application/campaign/dossier/placeRequest';
import { MAP_WORKING_MESSAGE } from '../../../application/campaign/dossier/writerMessages';
import { monsterListing } from '../../../application/compendium/listings';
import { browserStorage } from '../../../application/shared/storage';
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
import { type DossierIssue, parseDossier } from '../../../domain/campaign/dossier/parseDossier';
import type { CatalogEntry } from '../../../domain/catalog/CatalogEntry';
import { focusField } from '../../auth/focusField';
import { ConfirmBar } from '../../maps/ConfirmBar';
import { useLoad } from '../../pages/compendium/useLoad';
import { useServices } from '../../services/ServicesProvider';
import { AiDraftPanel } from './AiDraftPanel';
import { CatalogPicker } from './CatalogPicker';
import { DossierIndex, type Place } from './DossierIndex';
import { type Bestiary, FoePicker, PlaceSelect, placeLabel } from './LinkFields';
import { MapGenerationNotice } from './MapGenerationNotice';
import { PlaceEditor } from './PlaceEditor';
import { openEncounterId, PlaceEncounters } from './PlaceEncounters';
import { mapBoxId, mapButtonId } from './PlaceMap';
import { SaveWarnings, WARNINGS_TITLE_ID } from './SaveWarnings';
import { castCheckId, SceneCast } from './SceneCast';
import { pickId, ScenePlaces } from './ScenePlaces';
import { fieldIssue, type LiveErrors, SectionEditor, TextField } from './SectionEditor';
import {
  cardId,
  fieldId,
  GENERAL_FIELDS,
  itemName,
  itemRef,
  placeEditorCard,
  SECTIONS,
  sceneKey,
  sectionId,
  targetFieldId,
} from './sections';
import { useMapGeneration } from './useMapGeneration';
import { useMapShelf } from './useMapShelf';
import { useScrollFocusedFieldClear, useStickyOffsets } from './useStickyOffsets';
import '../../maps/maps.css';
import './dossier.css';
import '../../auth/forms.css';

const SAVED_MESSAGE = 'Dosier guardado.';
const NOT_SAVED_MESSAGE = 'No se ha guardado: revisa el campo marcado.';
const UNREADABLE_MESSAGE =
  'El dosier guardado está dañado y no se puede abrir. Si guardas, lo sustituyes por uno nuevo.';
const DRAFT_LOST_MESSAGE =
  'Este navegador no deja guardar el borrador: guarda el dosier antes de salir.';
const RECOVER_QUESTION =
  'Tienes cambios sin guardar de la última vez que abriste el dosier. ¿Quieres recuperarlos?';
const CONFLICT_QUESTION =
  'Alguien ha guardado el dosier mientras lo editabas. Si te quedas con la guardada, pierdes lo que has escrito aquí; si sobrescribes con tu versión, se pierde lo que guardó la otra persona. ¿Qué versión se queda?';
const EMPTY_TITLE = 'Aún no hay dosier';
const EMPTY_LEAD =
  'Aquí apuntas lo que solo sabe el máster: la trama, los lugares, las personas y los secretos de la campaña.';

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

const COMPLETE_ID = 'dossier-complete';

const newId = (): string => crypto.randomUUID();

type PlaceRemoval = {
  id: string;
  index: number;
  name: string;
  encounters: number;
  scenes: number;
};

const NO_ENCOUNTER_PLACE_WARNING =
  'Este encuentro no tiene lugar. Elige uno de la lista de más arriba.';
const NO_PLACE_MESSAGE = 'Ponle un nombre o una descripción al lugar antes de pedir su mapa.';

const capitalized = (text: string): string => `${text[0]?.toUpperCase()}${text.slice(1)}`;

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
  const { dossiers, compendium, board } = useServices();
  const drafts = useMemo(() => createDossierDraftStore(browserStorage(), userId), [userId]);
  const [offered, setOffered] = useState(() => drafts.load(campaignId));
  const [state, dispatch] = useReducer(
    editorReducer,
    startEditing(stored ?? emptyDossier(), opened ?? undefined),
  );
  const [writing, setWriting] = useState(stored !== null || unreadable || offered !== null);
  const [choosing, setChoosing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [completion, setCompletion] = useState<{ sent: Dossier; completed: Dossier } | null>(null);
  const [broken, setBroken] = useState(unreadable);
  const [version, setVersion] = useState(firstVersion);
  const [issue, setIssue] = useState<DossierIssue | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{
    dossier: Dossier;
    saved: string;
  } | null>(null);
  const [removing, setRemoving] = useState<PlaceRemoval | null>(null);
  const [openNotice, setOpenNotice] = useState<string | null>(
    () =>
      linkedNotice(linked) ??
      skippedNotice(linkSkipped) ??
      (opened && openedCleanedNotice(opened, cleaned)),
  );
  const baseline = useRef(opened ?? emptyDossier());
  const [saving, setSaving] = useState(false);
  const [going, setGoing] = useState(false);
  const goingNow = useRef(false);
  const [draftKept, setDraftKept] = useState(true);
  const [heard, setHeard] = useState('');
  const [current, setCurrent] = useState<Place | null>(null);
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set());
  const [reviewing, setReviewing] = useState(false);
  const told = useRef<string | null>(null);
  const lastPending = useRef<{ at: number; key: string } | null>(null);
  const [openCards, setOpenCards] = useState<Partial<Record<ItemSection, string | null>>>({});
  const [focus, setFocus] = useState<{ id: string; atTop?: true } | null>(null);
  const [returning, setReturning] = useState(returnTo);
  const [returned, setReturned] = useState<string | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLElement>(null);
  const library = useMapShelf();
  /** The editor where the map was last asked for (one request at a time): the same place can be open in its scene and in Lugares. */
  const drawnIn = useRef('');
  const draftNow = useRef(state.draft);
  draftNow.current = state.draft;
  const maps = useMapGeneration(campaignId, library.shelf, {
    onMade: (placeId, map) => {
      library.added(map);
      if (!draftNow.current.places.some((place) => place.id === placeId)) {
        setHeard(orphanMapMessage(map.name));
        return;
      }
      dispatch({ type: 'set-place-map', id: placeId, mapId: map.id });
      setHeard(madeMessage(map.name));
      setFocus({ id: mapButtonId('open', drawnIn.current) });
    },
    onStray: library.added,
  });
  const dirty = isDirty(state);
  const waiting = offered !== null || conflict !== null || removing !== null;
  const size = useMemo(() => sizeNotice(state.draft), [state.draft]);
  const progress = useMemo(() => dossierStatus(state.draft), [state.draft]);
  const listing = useLoad(
    async () => monsterListing(await compendium.monsters()).entries,
    [compendium],
  );
  const bestiary: Bestiary =
    listing.state.status === 'ready'
      ? { status: 'ready', monsters: listing.state.data }
      : listing.state.status === 'failed'
        ? { status: 'failed', retry: listing.retry }
        : { status: 'loading' };

  useStickyOffsets(bar, chips, writing);
  useScrollFocusedFieldClear();

  useEffect(() => {
    if (!focus) return;
    focusField(focus.id);
    if (focus.atTop) document.getElementById(focus.id)?.scrollIntoView?.({ block: 'start' });
  }, [focus]);

  useEffect(() => {
    if (offered !== null) return;
    if (dirty && JSON.stringify(state.draft) !== JSON.stringify(baseline.current))
      setDraftKept(drafts.save(campaignId, { dossier: state.draft, baseVersion: version }));
    else drafts.clear(campaignId);
  }, [offered, dirty, state.draft, version, drafts, campaignId]);

  // It waits for a save under way, which puts what it saved back in the form, and for an open question.
  useEffect(() => {
    if (completion === null || saving || waiting) return;
    const { dossier, ...did } = mergeCompletion(completion.sent, state.draft, completion.completed);
    setCompletion(null);
    dispatch({ type: 'restore', dossier });
    setHeard(completionMessage(did));
  }, [completion, saving, waiting, state.draft]);

  const toggle = (section: ItemSection, shown: boolean) =>
    setCurrent((now) => (shown ? section : now === section ? null : now));

  const openCard = (section: ItemSection, id: string | null) =>
    setOpenCards((now) => ({ ...now, [section]: id }));

  const go = (place: Place, focusId: string, card?: { section: ItemSection; id: string }) => {
    setCurrent(place);
    if (card) openCard(card.section, card.id);
    setFocus({ id: focusId, atTop: true });
  };

  // What was left unsaved is asked about first, since the place may only be there.
  useEffect(() => {
    if (returning === undefined || offered !== null) return;
    setReturning(undefined);
    const card = placeEditorCard(state.draft, returning);
    if (!card) return;
    setReturned(card.placeId);
    go(card.section, mapBoxId(returning), card);
  }, [returning, offered, state.draft]);

  const jump = (place: Place) =>
    go(place, place === 'general' ? fieldId('title') : sectionId(place));

  const goToEntry = (entry: DossierPending) => {
    const { section, itemId } = entry.target;
    go(
      section ?? 'general',
      targetFieldId(entry.target),
      section && itemId ? { section, id: itemId } : undefined,
    );
  };

  const pending = progress.pending;
  const goToNext = hasPending(pending)
    ? () => {
        const next = nextPending(pending, lastPending.current);
        lastPending.current = { at: next.at, key: pendingKey(next.entry) };
        goToEntry(next.entry);
      }
    : null;

  const live: LiveErrors = {
    error: (itemId, field, path) =>
      liveFieldError(progress.pending, touched, { itemId, field }, path),
    touch: (itemId, field) =>
      setTouched((now) =>
        now.has(touchKey(itemId, field)) ? now : new Set(now).add(touchKey(itemId, field)),
      ),
  };

  const change = (action: EditorAction) => {
    if (saving) return;
    setReviewing(false);
    setIssue(null);
    setFailure(null);
    setHeard('');
    dispatch(action);
  };

  const spec = (section: ItemSection) => SECTIONS.find((candidate) => candidate.key === section)!;

  const add = (section: ItemSection) => {
    if (saving) return;
    const id = newId();
    const { article, noun } = spec(section);
    change({ type: 'add', section, id });
    openCard(section, id);
    setFocus({ id: fieldId(spec(section).fields[0]!.name, id) });
    setHeard(`Se ha añadido ${article} ${noun} ${state.draft[section].length + 1}.`);
  };

  const remove = (section: ItemSection, id: string, index: number) => {
    if (saving) return;
    const links = section === 'places' ? placeLinks(state.draft, id) : null;
    if (links && links.encounters + links.scenes > 0) {
      const place = state.draft.places[index]!;
      setRemoving({ id, index, name: place.name.trim(), ...links });
      return;
    }
    take(section, id, index);
  };

  const take = (section: ItemSection, id: string, index: number) => {
    const item = state.draft[section][index] as Record<string, unknown>;
    const name = itemName(spec(section), item);
    change({ type: 'remove', section, id });
    setFocus({ id: `dossier-add-${section}` });
    setHeard(`Se ha quitado ${itemRef(spec(section), index)}${name ? `: ${name}` : ''}.`);
  };

  const move = (section: ItemSection, id: string, by: -1 | 1, index: number) => {
    if (saving) return;
    const list = state.draft[section] as readonly Record<string, unknown>[];
    const to = index + by;
    const name = itemName(spec(section), list[index] as Record<string, unknown>);
    change({ type: 'move', section, id, by });
    const atEdge = by === -1 ? to === 0 : to === list.length - 1;
    const stays = by === -1 ? 'up' : 'down';
    const other = by === -1 ? 'down' : 'up';
    setFocus({ id: `dossier-${atEdge ? other : stays}-${id}` });
    const who = name || capitalized(`${spec(section).noun} ${index + 1}`);
    setHeard(`${who} pasa al puesto ${to + 1} de ${list.length}.`);
  };

  const beforeField = (section: ItemSection, name: string, id: string) => {
    if (section !== 'encounters' || name !== 'foes') return null;
    const encounter = state.draft.encounters.find((item) => item.id === id) as DossierEncounter;
    const lacksPlace = progress.items.encounters.some(
      (item) => item.id === id && item.warnings.length > 0,
    );
    return (
      <>
        <PlaceSelect
          encounter={encounter}
          places={state.draft.places}
          busy={saving}
          dispatch={change}
        />
        {lacksPlace ? (
          <p class="dossier-warning">
            <span aria-hidden="true">▲</span> {NO_ENCOUNTER_PLACE_WARNING}
          </p>
        ) : null}
        <FoePicker
          encounter={encounter}
          bestiary={bestiary}
          busy={saving}
          dispatch={change}
          announce={setHeard}
        />
      </>
    );
  };

  const placeEditor = (place: DossierPlace, index: number, name: string, idKey: string) => {
    const uses = idKey === place.id ? placeUses(state.draft, place.id) : null;
    return (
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
          uses
            ? {
                uses,
                onGo: (use) =>
                  go(use.section, cardId(use.id), {
                    section: use.section,
                    id: use.id,
                  }),
              }
            : undefined
        }
        map={{
          campaignId,
          shelf: library.shelf,
          going,
          drawing: maps.working === place.id,
          drawingAny: maps.working !== null || maps.unsaved,
          onGo: () => void goTo(place.mapId as string, idKey),
          onGenerate: () => drawMap(place.id, place, idKey),
          onRetry: library.retry,
          onPick: (map) => {
            change({ type: 'set-place-map', id: place.id, mapId: map.id });
            setHeard(pickedMessage(map.name));
            setFocus({ id: mapButtonId('open', idKey) });
          },
          onUnlink: () => {
            change({ type: 'set-place-map', id: place.id, mapId: null });
            setHeard(unlinkedMessage);
            setFocus({ id: mapButtonId('choose', idKey) });
          },
        }}
      />
    );
  };

  const goTo = async (mapId: string, idKey: string) => {
    if (goingNow.current) return;
    goingNow.current = true;
    setGoing(true);
    try {
      setHeard((await goToPlace(board, campaignId, mapId)).message);
    } catch {
      setHeard(UNKNOWN_MESSAGE);
    } finally {
      goingNow.current = false;
      setGoing(false);
      setFocus({ id: mapButtonId('go', idKey) });
    }
  };

  const fieldsOf = (section: ItemSection, id: string, name: string, index: number) =>
    section === 'places'
      ? placeEditor(state.draft.places[index] as DossierPlace, index, name, id)
      : null;

  const afterFields = (section: ItemSection, id: string) => {
    if (section !== 'scenes') return null;
    const scene = state.draft.scenes.find((item) => item.id === id) as DossierScene;
    const at = (place: DossierPlace) => state.draft.places.indexOf(place);
    const nameOf = (place: DossierPlace) => placeLabel(place, at(place));
    return (
      <>
        <ScenePlaces
          scene={scene}
          places={state.draft.places}
          busy={saving}
          shown={returned}
          renderPlace={(place, index) => (
            <>
              {placeEditor(
                place,
                index,
                `Lugar ${index + 1}: ${place.name.trim() || 'sin nombre'}`,
                sceneKey(scene.id, place.id),
              )}
              <PlaceEncounters
                placeId={place.id}
                idKey={sceneKey(scene.id, place.id)}
                encounters={state.draft.encounters}
                busy={saving}
                onOpen={(id) => go('encounters', cardId(id), { section: 'encounters', id })}
                onCreate={(title, notes) => {
                  const id = newId();
                  change({ type: 'add', section: 'encounters', id });
                  change({ type: 'edit', section: 'encounters', id, field: 'title', value: title });
                  change({ type: 'edit', section: 'encounters', id, field: 'notes', value: notes });
                  change({ type: 'set-place', id, placeId: place.id });
                  setHeard(`Se ha creado el encuentro ${title} en ${nameOf(place)}.`);
                  setFocus({ id: openEncounterId(sceneKey(scene.id, place.id), id) });
                }}
              />
            </>
          )}
          onPick={(place) => {
            change({
              type: 'toggle-scene-place',
              id: scene.id,
              placeId: place.id,
            });
            setHeard(`Se ha añadido ${nameOf(place)} a la escena.`);
            setFocus({ id: fieldId('name', sceneKey(scene.id, place.id)) });
          }}
          onCreate={(name, description) => {
            const placeId = newId();
            change({
              type: 'add-place-to-scene',
              id: scene.id,
              placeId,
              name,
              description,
            });
            setHeard(`Se ha creado el lugar ${name} y se ha añadido a la escena.`);
            setFocus({ id: fieldId('name', sceneKey(scene.id, placeId)) });
            return placeId;
          }}
          onUnlink={(place) => {
            change({
              type: 'toggle-scene-place',
              id: scene.id,
              placeId: place.id,
            });
            setHeard(`Se ha quitado ${nameOf(place)} de la escena. El lugar sigue en el dosier.`);
            setFocus({ id: pickId(scene.id) });
          }}
        />
        <SceneCast
          scene={scene}
          dossier={state.draft}
          busy={saving}
          onToggle={(section, itemId) =>
            change({ type: 'toggle-scene-cast', id: scene.id, section, itemId })
          }
          onCreateNpc={(name, role) => {
            const npcId = newId();
            change({ type: 'add', section: 'npcs', id: npcId });
            change({ type: 'edit', section: 'npcs', id: npcId, field: 'name', value: name });
            change({ type: 'edit', section: 'npcs', id: npcId, field: 'role', value: role });
            change({ type: 'toggle-scene-cast', id: scene.id, section: 'npcs', itemId: npcId });
            setHeard(`Se ha creado el PNJ ${name} y aparece en la escena.`);
            setFocus({ id: castCheckId(scene.id, npcId) });
          }}
        />
      </>
    );
  };

  const drawMap = (id: string, place: { name: string; description: string }, idKey: string) => {
    if (maps.working !== null) return;
    if (maps.unsaved) {
      maps.say(UNSAVED_BLOCKS_MESSAGE);
      return;
    }
    const request = placeRequest(place);
    if (request === null) {
      maps.say(NO_PLACE_MESSAGE);
      setFocus({ id: fieldId('name', idKey) });
      return;
    }
    drawnIn.current = idKey;
    void maps.ask(id, request, place.name.trim());
  };

  const cancelRemoval = () => {
    setFocus({ id: `dossier-remove-${(removing as PlaceRemoval).id}` });
    setRemoving(null);
  };

  const confirmRemoval = () => {
    const { id, index } = removing as PlaceRemoval;
    setRemoving(null);
    take('places', id, index);
  };

  const kept = (dossier: Dossier, newVersion: number, message: string) => {
    setVersion(newVersion);
    setBroken(false);
    setOpenNotice(null);
    baseline.current = dossier;
    dispatch({ type: 'saved', dossier });
    setHeard(message);
  };

  const save = (event: Event) => {
    event.preventDefault();
    return attempt();
  };

  const saveAnyway = () => {
    told.current = warningsKey(progress.pending);
    setFocus({ id: 'dossier-save' });
    return attempt();
  };

  const review = () => {
    setReviewing(false);
    goToEntry(firstWarning(progress.pending)!);
  };

  const attempt = async () => {
    if (saving || waiting || !dirty) return;
    if (maps.working !== null) {
      maps.say(SAVE_WAITS_FOR_MAP_MESSAGE);
      return;
    }
    const parsed = parseDossier(state.draft);
    if (!parsed.ok) {
      setIssue(parsed.issue);
      setFailure(null);
      setReviewing(false);
      setHeard(NOT_SAVED_MESSAGE);
      setTouched((now) => new Set([...now, ...requiredKeys(progress.pending)]));
      const blocking = firstRequired(progress.pending);
      if (blocking) goToEntry(blocking);
      return;
    }
    const noted = warningsKey(progress.pending);
    if (noted !== '' && noted !== told.current) {
      setReviewing(true);
      setHeard('');
      setFocus({ id: WARNINGS_TITLE_ID });
      return;
    }
    setReviewing(false);
    setFailure(null);
    setHeard('');
    setSaving(true);
    const result = await dossiers.save(campaignId, parsed.dossier, version);
    setSaving(false);
    const message = [SAVED_MESSAGE, cleanedNotice(state.draft, parsed.cleaned)]
      .filter(Boolean)
      .join(' ');
    if (result.ok) kept(parsed.dossier, result.value, message);
    else if (result.error === 'conflict') setConflict({ dossier: parsed.dossier, saved: message });
    else setFailure(dossierErrorMessage(result.error));
  };

  const overwrite = async () => {
    const { dossier: mine, saved: message } = conflict as NonNullable<typeof conflict>;
    setConflict(null);
    setSaving(true);
    const result = await overwriteDossier(dossiers, campaignId, mine);
    setSaving(false);
    if (result.ok) {
      kept(mine, result.value, message);
      setFocus({ id: 'dossier-save' });
    } else {
      setFailure(dossierErrorMessage(result.error));
      setFocus({ id: 'dossier-failure' });
    }
  };

  const keepStored = () => {
    drafts.clear(campaignId);
    reload();
  };

  const recover = () => {
    const draft = offered!;
    setOffered(null);
    setOpenNotice(null);
    setWriting(true);
    setVersion(draft.baseVersion);
    dispatch({ type: 'restore', dossier: draft.dossier });
    focusTitle();
  };

  const creatures = () => creaturesOrNone(async () => (await compendium.monsters()).entries);

  /** A dossier that comes from outside is linked by its texts. */
  const linkedFromText = async (
    dossier: Dossier,
    link: typeof linkFoes = linkLegacyDossier,
  ): Promise<Dossier> => {
    const result = link(dossier, await creatures());
    setOpenNotice(linkedNotice(result.linked) ?? skippedNotice(result.skipped));
    return result.dossier;
  };

  const loadFromCatalog = async (entry: CatalogEntry) => {
    setChoosing(false);
    setWriting(true);
    dispatch({ type: 'restore', dossier: await linkedFromText(entry.dossier) });
    setHeard(`Se ha cargado el dosier de ${entry.title}: revísalo y guarda cuando quieras.`);
    setFocus({ id: fieldId('title') });
  };

  const loadFromAi = async (dossier: Dossier) => {
    setAsking(false);
    setWriting(true);
    dispatch({ type: 'restore', dossier: await linkedFromText(dossier, linkFoes) });
    setHeard('El máster ha preparado el dosier: revísalo y guarda cuando quieras.');
    setFocus({ id: fieldId('title') });
  };

  const receiveCompletion = async (dossier: Dossier, sent: Dossier) => {
    const { dossier: completed } = linkFoes(dossier, await creatures());
    const inPanel = document.activeElement?.closest('.dossier-ai');
    setAsking(false);
    setCompletion({ sent, completed });
    if (inPanel) setFocus({ id: COMPLETE_ID });
  };

  const discard = () => {
    drafts.clear(campaignId);
    setOffered(null);
    focusTitle();
  };

  if (!writing) {
    return (
      <section class="section" aria-labelledby="dossier-empty">
        <h2 id="dossier-empty">{EMPTY_TITLE}</h2>
        <p>{EMPTY_LEAD}</p>
        <div class="dossier-ways">
          <button
            class="button"
            type="button"
            onClick={() => {
              setWriting(true);
              setFocus({ id: fieldId('title') });
            }}
          >
            Escribirlo a mano
          </button>
          <button
            id="dossier-from-catalog"
            class="button button-quiet"
            type="button"
            aria-expanded={choosing}
            onClick={() => {
              setChoosing(true);
              setFocus({ id: 'dossier-picker-title' });
            }}
          >
            Preparar desde el catálogo
          </button>
          <button
            id="dossier-from-ai"
            class="button button-quiet"
            type="button"
            aria-expanded={asking}
            onClick={() => {
              setAsking(true);
              setFocus({ id: 'dossier-ai-title' });
            }}
          >
            Que lo prepare la IA
          </button>
        </div>
        {choosing ? (
          <CatalogPicker
            onPick={loadFromCatalog}
            onCancel={() => {
              setChoosing(false);
              setFocus({ id: 'dossier-from-catalog' });
            }}
          />
        ) : null}
        {asking ? (
          <AiDraftPanel
            campaignId={campaignId}
            onDrafted={loadFromAi}
            onCancel={() => {
              setAsking(false);
              setFocus({ id: 'dossier-from-ai' });
            }}
          />
        ) : null}
      </section>
    );
  }

  const status =
    maps.working !== null
      ? MAP_WORKING_MESSAGE
      : maps.notice?.kind === 'cancelled'
        ? maps.notice.text
        : heard;
  const counts = barCounts(progress.pending);
  const first = firstToFix(progress.pending);
  const listed = reviewing ? warningLines(state.draft, progress.pending) : null;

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
      <div class="dossier-complete" inert={waiting}>
        <button
          id={COMPLETE_ID}
          class="button button-quiet"
          type="button"
          aria-expanded={asking}
          onClick={() => {
            setAsking(true);
            setFocus({ id: 'dossier-ai-title' });
          }}
        >
          Completar con la IA
        </button>
        {asking ? (
          <AiDraftPanel
            campaignId={campaignId}
            begun={() => draftNow.current}
            onDrafted={(dossier, sent) => receiveCompletion(dossier, sent as Dossier)}
            onCancel={() => {
              setAsking(false);
              setFocus({ id: COMPLETE_ID });
            }}
          />
        ) : null}
      </div>
      <div class="dossier-layout">
        <DossierIndex
          status={progress}
          current={current}
          chips={chips}
          onGo={jump}
          onNext={goToNext}
        />
        <form class="form dossier" noValidate aria-busy={saving} inert={waiting} onSubmit={save}>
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
                value={state.draft[field.name]}
                readOnly={saving}
                issue={fieldIssue(issue, live, null, field.name, field.name)}
                onBlur={() => live.touch(null, field.name)}
                onInput={(value) => change({ type: 'edit-general', field: field.name, value })}
              />
            ))}
          </fieldset>
          <div class="dossier-sections">
            {SECTIONS.map((section) => (
              <SectionEditor
                key={section.key}
                spec={section}
                items={state.draft[section.key]}
                open={current === section.key}
                status={progress.sections[section.key]}
                itemStatuses={progress.items[section.key]}
                metas={itemMetas(state.draft, section.key)}
                openId={openCards[section.key] ?? null}
                onOpenItem={(id) => openCard(section.key, id)}
                busy={saving}
                issue={issue}
                live={live}
                onToggle={(shown) => toggle(section.key, shown)}
                dispatch={change}
                onAdd={() => add(section.key)}
                onRemove={(id, index) => remove(section.key, id, index)}
                onMove={(id, by, index) => move(section.key, id, by, index)}
                beforeField={(name, item) => beforeField(section.key, name, item.id)}
                fieldsOf={(item, name, index) => fieldsOf(section.key, item.id, name, index)}
                afterFields={(item) => afterFields(section.key, item.id)}
              />
            ))}
          </div>
          <div class="dossier-bar" ref={bar}>
            {listed ? (
              <SaveWarnings
                lines={listed.lines}
                more={listed.more}
                onSave={saveAnyway}
                onReview={review}
              />
            ) : null}
            <div class="dossier-notices">
              <p class="form-status" role="status">
                {status}
              </p>
              {issue?.path === '' ? (
                <p class="form-error" role="alert">
                  {describeIssue(issue)}
                </p>
              ) : null}
              {failure ? (
                <p id="dossier-failure" class="form-error" role="alert" tabIndex={-1}>
                  {failure}
                </p>
              ) : null}
              <MapGenerationNotice
                working={maps.working !== null}
                seconds={maps.seconds}
                notice={maps.notice}
                unsaved={maps.unsaved}
                onCancel={maps.cancel}
                onRetry={maps.retrySave}
                onDiscard={maps.discard}
              />
              {size ? <p class="form-note">{size}</p> : null}
              {draftKept ? null : <p class="form-note">{DRAFT_LOST_MESSAGE}</p>}
              {counts.required || counts.warned ? (
                <p class="dossier-pending">
                  {counts.required ? (
                    <span class="dossier-pending-required">
                      <span aria-hidden="true">✕</span> {counts.required}
                    </span>
                  ) : null}
                  {counts.warned ? (
                    <span>
                      <span aria-hidden="true">▲</span> {counts.warned}
                    </span>
                  ) : null}
                </p>
              ) : null}
              {dirty ? <p class="form-note">Tienes cambios sin guardar.</p> : null}
            </div>
            <div class="dossier-actions">
              {first ? (
                <button type="button" class="button button-quiet" onClick={() => goToEntry(first)}>
                  Ir al primero
                </button>
              ) : null}
              <button
                id="dossier-save"
                class="button"
                type="submit"
                aria-disabled={saving || !dirty ? 'true' : undefined}
              >
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </form>
      </div>
      {conflict ? (
        <ConfirmBar
          question={CONFLICT_QUESTION}
          confirmLabel="Sobrescribir con mi versión"
          cancelLabel="Quedarme con la guardada"
          onConfirm={overwrite}
          onCancel={keepStored}
        />
      ) : null}
      {removing ? (
        <ConfirmBar
          question={removePlaceQuestion(removing)}
          confirmLabel="Quitar el lugar"
          cancelLabel="Conservarlo"
          onConfirm={confirmRemoval}
          onCancel={cancelRemoval}
        />
      ) : null}
    </>
  );
}
