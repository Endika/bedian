import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { BoardSummary } from '../../../application/board/BoardGateway';
import { boardFailureMessage } from '../../../application/board/boardMessages';
import { blankMap } from '../../../application/board/editor/blankMap';
import { mapErrorMessage } from '../../../application/board/messages';
import { libraryFullMessage } from '../../../application/campaign/dossier/placeMap';
import { MAP_WORKING_MESSAGE } from '../../../application/campaign/dossier/writerMessages';
import {
  bringGroupToBoard,
  bringGroupToMap,
  noteScene,
} from '../../../application/campaign/play/bringGroup';
import { improvisedBoards } from '../../../application/campaign/play/improvisedScenes';
import { linkSceneMap, sceneLabel } from '../../../application/campaign/play/linkSceneMap';
import {
  IMPROVISED_MADE_MESSAGE,
  NO_SCENES_MESSAGE,
} from '../../../application/campaign/play/playMessages';
import {
  type EncounterToPrepare,
  prepareEncounter,
  prepareOnArrival,
} from '../../../application/campaign/play/prepareEncounter';
import { saveScenes, sceneProblem } from '../../../application/campaign/play/saveScenes';
import { type SceneCard, sceneCards } from '../../../application/campaign/play/sceneCards';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { GmMode } from '../../../domain/campaign/tableSettings';
import type { MonsterIndexEntry } from '../../../domain/rules/RuleProfile';
import { focusField } from '../../auth/focusField';
import { useServices } from '../../services/ServicesProvider';
import { MapGenerationNotice } from '../dossier/MapGenerationNotice';
import { useMapGeneration } from '../dossier/useMapGeneration';
import { useMapShelf } from '../dossier/useMapShelf';
import { ImprovisedBoards, improvisedButtonId } from './ImprovisedBoards';
import { type ImprovisedMap, ImprovisedScene } from './ImprovisedScene';
import { encounterButtonId, playButtonId, SceneCardView } from './SceneCardView';
import '../dossier/dossier.css';
import './play.css';

const BASIC_COLUMNS = 20;
const BASIC_ROWS = 15;

/** A card whose button to bring the group is there: its map is in the library. */
type LinkedCard = SceneCard & { map: { kind: 'linked' } };

type Props = {
  campaignId: string;
  stored: Dossier;
  version: number;
  currentSceneId: string | null;
  /** The creatures of the bestiary, to name and size the foes of an encounter. */
  monsters: readonly MonsterIndexEntry[];
  /** With the AI as game master the foes of a place are put on its board as the group arrives. */
  gmMode: GmMode | null;
};

/** What a scene's place is called on a map: the name the game master gave it, or else its position. */
const mapNameOf = (card: SceneCard): string => card.place?.name || sceneLabel(card.number);

/** The foes of these encounters of the place of a card, which the card's map draws. */
const placeEncounters = (
  card: LinkedCard,
  encounters: SceneCard['encounters'],
): EncounterToPrepare => ({
  foeList: encounters.flatMap(({ foeList }) => foeList),
  placeName: mapNameOf(card),
  mapId: card.map.map.id,
});

/** The scenes of a campaign as cards: take the table to one, give it a map, or make one up. */
export function PlayCampaign({
  campaignId,
  stored,
  version: firstVersion,
  currentSceneId,
  monsters,
  gmMode,
}: Props) {
  const { board, dossiers, maps } = useServices();
  const library = useMapShelf();
  const [dossier, setDossier] = useState(stored);
  const [current, setCurrent] = useState(currentSceneId);
  const [boards, setBoards] = useState<readonly BoardSummary[]>([]);
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const [message, setMessage] = useState('');
  const [bringing, setBringing] = useState<string | null>(null);
  const [preparing, setPreparing] = useState<string | null>(null);
  const [drawingScene, setDrawingScene] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string } | null>(null);
  const focusAfter = useRef('');
  const held = useRef({ dossier, version: firstVersion });
  held.current.dossier = dossier;
  const drawing = useRef<string | null>(null);

  const refreshBoards = async () => {
    const listed = await board.listBoards(campaignId);
    if (listed.ok) setBoards(listed.value);
  };

  useEffect(() => {
    void refreshBoards();
  }, [board, campaignId]);

  useEffect(() => {
    if (focus) focusField(focus.id);
  }, [focus]);

  const keep = async (next: Dossier): Promise<boolean> => {
    const saved = await saveScenes(dossiers, campaignId, next, held.current.version);
    if (!saved.ok) {
      setMessage(saved.message);
      return false;
    }
    held.current = { dossier: next, version: saved.version };
    setDossier(next);
    return true;
  };

  /** Runs one task at a time: a second click before the screen has caught up with the first does nothing. The focus goes back to `focusAfter`. */
  const exclusive = async <T,>(task: () => Promise<T>, otherwise: T): Promise<T> => {
    if (running.current) return otherwise;
    running.current = true;
    setPending(true);
    try {
      return await task();
    } finally {
      running.current = false;
      setPending(false);
      setFocus({ id: focusAfter.current });
    }
  };

  const generation = useMapGeneration(campaignId, library.shelf, {
    onMade: async (placeId, map) => {
      library.added(map);
      const sceneId = drawing.current as string;
      focusAfter.current = playButtonId('generate', sceneId);
      const linked = await exclusive(
        () => keep(linkSceneMap(held.current.dossier, sceneId, placeId, map.id)),
        false,
      );
      if (linked) setFocus({ id: playButtonId('bring', sceneId) });
    },
    onStray: library.added,
  });

  const busy = pending || generation.working !== null || generation.unsaved;
  const cards = useMemo(
    () =>
      library.shelf.status === 'ready' ? sceneCards(dossier, library.shelf.maps, current) : null,
    [dossier, library.shelf, current],
  );

  /** What a map for this scene would do to the dossier, said before any map is made for it. */
  const problemWith = (card: SceneCard, placeId: string): string | null =>
    sceneProblem(linkSceneMap(held.current.dossier, card.id, placeId, crypto.randomUUID()));

  const generate = (card: SceneCard, prompt: string) => {
    const placeId = card.place?.id ?? crypto.randomUUID();
    const problem = problemWith(card, placeId);
    setMessage(problem ?? '');
    if (problem !== null) return;
    drawing.current = card.id;
    setDrawingScene(card.id);
    void generation.ask(placeId, prompt, mapNameOf(card));
  };

  /** A blank map in the library under `name`, or null with the reason said. */
  const basicMap = async (name: string): Promise<string | null> => {
    const full = await libraryFullMessage(library.shelf, maps);
    if (full !== null) {
      setMessage(full);
      return null;
    }
    const id = crypto.randomUUID();
    const made = await maps.create({ id, name, map: blankMap(BASIC_COLUMNS, BASIC_ROWS) });
    if (!made.ok) {
      setMessage(mapErrorMessage(made.error));
      return null;
    }
    library.added({
      id,
      name,
      width: BASIC_COLUMNS,
      height: BASIC_ROWS,
      updatedAt: made.value.updatedAt,
    });
    return id;
  };

  /** Takes a map made for a task that then failed out of the library, so that none is left that nothing uses. */
  const discardMap = async (mapId: string) => {
    if ((await maps.delete(mapId)).ok) library.removed(mapId);
  };

  const basic = (card: SceneCard) =>
    exclusive(async () => {
      setMessage('');
      focusAfter.current = playButtonId('basic', card.id);
      const placeId = card.place?.id ?? crypto.randomUUID();
      const problem = problemWith(card, placeId);
      if (problem !== null) {
        setMessage(problem);
        return;
      }
      const mapId = await basicMap(mapNameOf(card));
      if (mapId === null) return;
      if (await keep(linkSceneMap(held.current.dossier, card.id, placeId, mapId))) {
        focusAfter.current = playButtonId('bring', card.id);
      } else {
        await discardMap(mapId);
      }
    }, undefined);

  const bring = (card: LinkedCard) =>
    exclusive(async () => {
      focusAfter.current = playButtonId('bring', card.id);
      setBringing(card.id);
      setMessage('');
      const arrived = await bringGroupToMap(board, campaignId, card.map.map.id);
      const outcome = await noteScene(
        dossiers,
        campaignId,
        card.id,
        gmMode === 'ia'
          ? await prepareOnArrival(
              board,
              campaignId,
              arrived,
              placeEncounters(card, card.encounters),
              monsters,
            )
          : arrived,
      );
      if (outcome.noted) setCurrent(card.id);
      setMessage(outcome.message);
      setBringing(null);
      await refreshBoards();
    }, undefined);

  const prepare = (card: LinkedCard, encounterId: string) =>
    exclusive(async () => {
      focusAfter.current = encounterButtonId(encounterId);
      setPreparing(encounterId);
      setMessage('');
      const encounter = card.encounters.filter(({ id }) => id === encounterId);
      const prepared = await prepareEncounter(
        board,
        campaignId,
        placeEncounters(card, encounter),
        monsters,
      );
      setMessage(prepared.message);
      setPreparing(null);
    }, undefined);

  const bringImprovised = (boardId: string) =>
    exclusive(async () => {
      focusAfter.current = improvisedButtonId(boardId);
      setBringing(boardId);
      setMessage('');
      const outcome = await noteScene(
        dossiers,
        campaignId,
        null,
        await bringGroupToBoard(board, campaignId, boardId),
      );
      if (outcome.noted) setCurrent(null);
      setMessage(outcome.message);
      setBringing(null);
      await refreshBoards();
    }, undefined);

  const improvise = (name: string, choice: ImprovisedMap): Promise<boolean> =>
    exclusive(async () => {
      setMessage('');
      focusAfter.current = 'play-improvised-name';
      const made = choice.kind === 'basic' ? await basicMap(name) : choice.mapId;
      if (made === null) return false;
      const created = await board.create({ campaignId, mapId: made, name });
      if (!created.ok) {
        setMessage(boardFailureMessage(created));
        if (choice.kind === 'basic') await discardMap(made);
        return false;
      }
      await refreshBoards();
      setMessage(IMPROVISED_MADE_MESSAGE);
      focusAfter.current = improvisedButtonId(created.value.boardId);
      return true;
    }, false);

  const improvised = improvisedBoards(boards, dossier);
  const shelfMaps = library.shelf.status === 'ready' ? library.shelf.maps : [];

  return (
    <>
      <div aria-live="polite">
        {generation.working !== null ? <p class="form-note">{MAP_WORKING_MESSAGE}</p> : null}
        {message ? <p class="panel">{message}</p> : null}
      </div>
      <MapGenerationNotice
        working={generation.working !== null}
        seconds={generation.seconds}
        notice={generation.notice}
        unsaved={generation.unsaved}
        onCancel={generation.cancel}
        onRetry={() => void generation.retrySave()}
        onDiscard={generation.discard}
      />
      {cards === null ? (
        <p class="panel" role="status">
          {library.shelf.status === 'failed' ? library.shelf.message : 'Abriendo tu mapoteca…'}
        </p>
      ) : cards.length === 0 ? (
        <p class="panel">{NO_SCENES_MESSAGE}</p>
      ) : (
        <ol class="play-cards">
          {cards.map((card) => (
            <SceneCardView
              key={card.id}
              card={card}
              busy={busy}
              doing={
                preparing !== null && card.encounters.some(({ id }) => id === preparing)
                  ? preparing
                  : bringing === card.id
                    ? 'bring'
                    : generation.working !== null && drawingScene === card.id
                      ? 'draw'
                      : null
              }
              onBring={() => void bring(card as LinkedCard)}
              onPrepare={(encounterId) => void prepare(card as LinkedCard, encounterId)}
              onGenerate={(prompt) => generate(card, prompt)}
              onBasic={() => void basic(card)}
            />
          ))}
        </ol>
      )}
      <ImprovisedBoards
        boards={improvised}
        maps={shelfMaps}
        busy={busy}
        doing={bringing}
        onBring={(boardId) => void bringImprovised(boardId)}
      />
      <ImprovisedScene
        maps={shelfMaps}
        defaultName={sceneLabel(dossier.scenes.length + improvised.length + 1)}
        busy={busy}
        onMake={improvise}
      />
    </>
  );
}
