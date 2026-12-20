import { useId, useState } from 'preact/hooks';
import { MISSING_MAP_MESSAGE } from '../../../application/campaign/dossier/placeMapMessages';
import { placeRequest } from '../../../application/campaign/dossier/placeRequest';
import type { SceneCard } from '../../../application/campaign/play/sceneCards';
import { MAX_MAP_REQUEST_LENGTH } from '../../../domain/board/plan/mapRequest';
import { MapThumbnail } from '../../maps/MapThumbnail';

type Props = {
  card: SceneCard;
  /** Something is under way: no button works until it ends. */
  busy: boolean;
  /** What is under way on this scene, if anything: `'bring'`, `'draw'` or the id of the encounter being prepared. */
  doing: string | null;
  onBring(): void;
  /** Puts the foes of the encounter on the board of this place, hidden. */
  onPrepare(encounterId: string): void;
  /** `prompt` is what the game master read and agreed to send to the AI; `secrets` is whether the map may have traps and secrets. */
  onGenerate(prompt: string, secrets: boolean): void;
  onBasic(): void;
};

export type PlayButton = 'bring' | 'generate' | 'basic';

export const encounterButtonId = (encounterId: string): string => `play-encounter-${encounterId}`;

export const playButtonId = (kind: PlayButton, sceneId: string): string =>
  `play-${kind}-${sceneId}`;

/** A summary longer than this is cut to a few lines until the person asks for the rest. */
const LONG_SUMMARY = 140;

/** A scene of the dossier, with the picture of its map and what can be done with it at the table. */
export function SceneCardView({
  card,
  busy,
  doing,
  onBring,
  onPrepare,
  onGenerate,
  onBasic,
}: Props) {
  const promptId = useId();
  const summaryId = useId();
  const [expanded, setExpanded] = useState(false);
  const [asking, setAsking] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [secrets, setSecrets] = useState(false);
  const startingPrompt = () =>
    placeRequest({ name: card.place?.name ?? '', description: card.place?.description ?? '' }) ??
    '';
  const long = card.summary.length > LONG_SUMMARY;
  const encounters = card.current && card.map.kind === 'linked' ? card.encounters : [];
  const of = (
    <span class="visually-hidden">
      {' '}
      de la escena {card.number}: {card.title}
    </span>
  );

  return (
    <li class="play-card" data-current={card.current ? 'true' : undefined}>
      <h2 class="play-card-title">
        <span class="play-card-number">Escena {card.number}</span> {card.title}
      </h2>
      {card.current ? <p class="play-card-here">El grupo está aquí</p> : null}
      {card.summary ? (
        <>
          <p id={summaryId} class="play-card-summary" data-open={expanded ? 'true' : undefined}>
            {card.summary}
          </p>
          {long ? (
            <button
              class="button button-quiet play-card-more"
              type="button"
              aria-expanded={expanded}
              aria-controls={summaryId}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Leer menos' : 'Leer más'}
            </button>
          ) : null}
        </>
      ) : null}
      {card.place ? <p class="form-note">Lugar: {card.place.name}</p> : null}
      {card.map.kind === 'linked' ? (
        <MapThumbnail mapId={card.map.map.id} name={card.map.map.name} />
      ) : null}
      {card.map.kind === 'missing' ? <p class="form-error">{MISSING_MAP_MESSAGE}</p> : null}
      {card.map.kind === 'none' ? (
        <p class="form-note">
          {card.place ? 'Este lugar aún no tiene mapa.' : 'Esta escena no tiene lugar ni mapa.'}
        </p>
      ) : null}
      {asking && card.map.kind !== 'linked' ? (
        <form
          class="play-prompt"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || prompt.trim() === '') return;
            setAsking(false);
            onGenerate(prompt.trim(), secrets);
          }}
        >
          <label for={promptId}>Qué debe dibujar la IA</label>
          <textarea
            id={promptId}
            rows={3}
            maxLength={MAX_MAP_REQUEST_LENGTH}
            value={prompt}
            onInput={(event) => setPrompt(event.currentTarget.value)}
          />
          <label class="check-inline">
            <input
              type="checkbox"
              checked={secrets}
              onChange={(event) => setSecrets(event.currentTarget.checked)}
            />{' '}
            Con trampas y secretos
          </label>
          <p class="form-note">Esto es lo único que se envía a la IA, y el mapa será tuyo.</p>
          <div class="dossier-actions">
            <button class="button" type="submit" disabled={busy || prompt.trim() === ''}>
              Dibujar mapa
            </button>
            <button class="button button-quiet" type="button" onClick={() => setAsking(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      {encounters.length > 0 ? (
        <ul class="play-encounters" aria-label="Encuentros de este lugar">
          {encounters.map((encounter) => (
            <li key={encounter.id}>
              <span class="play-encounter-title">{encounter.title}</span>
              <button
                id={encounterButtonId(encounter.id)}
                class="button button-quiet"
                type="button"
                disabled={busy}
                onClick={() => onPrepare(encounter.id)}
              >
                {doing === encounter.id ? 'Preparando…' : 'Preparar el encuentro'}
                <span class="visually-hidden">: {encounter.title}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div class="dossier-actions">
        {card.map.kind === 'linked' ? (
          <button
            id={playButtonId('bring', card.id)}
            class="button"
            type="button"
            disabled={busy}
            onClick={onBring}
          >
            {doing === 'bring' ? 'Llevando…' : 'Llevar al grupo aquí'}
            {of}
          </button>
        ) : (
          <>
            <button
              id={playButtonId('generate', card.id)}
              class="button"
              type="button"
              disabled={busy}
              aria-expanded={asking}
              onClick={() => {
                setPrompt(startingPrompt());
                setSecrets(false);
                setAsking(true);
              }}
            >
              {doing === 'draw' ? 'Dibujando…' : 'Generar mapa'}
              {of}
            </button>
            <button
              id={playButtonId('basic', card.id)}
              class="button button-quiet"
              type="button"
              disabled={busy}
              onClick={onBasic}
            >
              Mapa básico
              {of}
            </button>
          </>
        )}
      </div>
    </li>
  );
}
