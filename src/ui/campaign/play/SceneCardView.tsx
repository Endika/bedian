import { MISSING_MAP_MESSAGE } from '../../../application/campaign/dossier/placeMapMessages';
import type { SceneCard } from '../../../application/campaign/play/sceneCards';
import { MapThumbnail } from '../dossier/MapThumbnail';

type Props = {
  card: SceneCard;
  /** Something is under way: no button works until it ends. */
  busy: boolean;
  /** What is under way on this scene, if anything. */
  doing: 'bring' | 'draw' | null;
  onBring(): void;
  onGenerate(): void;
  onBasic(): void;
};

const bringButtonId = (sceneId: string): string => `play-bring-${sceneId}`;

/** A scene of the dossier, with the picture of its map and what can be done with it at the table. */
export function SceneCardView({ card, busy, doing, onBring, onGenerate, onBasic }: Props) {
  const name = `Escena ${card.number}: ${card.title}`;
  return (
    <li class="play-card" data-current={card.current ? 'true' : undefined}>
      <h2 class="play-card-title">
        <span class="play-card-number">Escena {card.number}</span> {card.title}
      </h2>
      {card.current ? <p class="play-card-here">El grupo está aquí</p> : null}
      {card.summary ? (
        <p class="play-card-summary" title={card.summary}>
          {card.summary}
        </p>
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
      <div class="dossier-actions">
        {card.map.kind === 'linked' ? (
          <button
            id={bringButtonId(card.id)}
            class="button"
            type="button"
            disabled={busy}
            aria-label={`Llevar al grupo aquí: ${name}`}
            onClick={onBring}
          >
            {doing === 'bring' ? 'Llevando…' : 'Llevar al grupo aquí'}
          </button>
        ) : (
          <>
            <button
              class="button"
              type="button"
              disabled={busy}
              aria-label={`Generar mapa de ${name}`}
              onClick={onGenerate}
            >
              {doing === 'draw' ? 'Dibujando…' : 'Generar mapa'}
            </button>
            <button
              class="button button-quiet"
              type="button"
              disabled={busy}
              aria-label={`Mapa básico para ${name}`}
              onClick={onBasic}
            >
              Mapa básico
            </button>
          </>
        )}
      </div>
    </li>
  );
}
