import { useState } from 'preact/hooks';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { CatalogEntry } from '../../../domain/catalog/CatalogEntry';
import { AiDraftPanel } from './AiDraftPanel';
import { CatalogPicker } from './CatalogPicker';

const EMPTY_TITLE = 'Aún no hay dosier';
const EMPTY_LEAD =
  'Aquí apuntas lo que solo sabe el máster: la trama, los lugares, las personas y los secretos de la campaña.';

type Props = {
  campaignId: string;
  focusOn(id: string): void;
  onWrite(): void;
  onPick(entry: CatalogEntry): void;
  onDrafted(dossier: Dossier): void;
};

/** The ways to begin a dossier when there is none. */
export function DossierStart({ campaignId, focusOn, onWrite, onPick, onDrafted }: Props) {
  const [choosing, setChoosing] = useState(false);
  const [asking, setAsking] = useState(false);
  return (
    <section class="section" aria-labelledby="dossier-empty">
      <h2 id="dossier-empty">{EMPTY_TITLE}</h2>
      <p>{EMPTY_LEAD}</p>
      <div class="dossier-ways">
        <button class="button" type="button" onClick={onWrite}>
          Escribirlo a mano
        </button>
        <button
          id="dossier-from-catalog"
          class="button button-quiet"
          type="button"
          aria-expanded={choosing}
          onClick={() => {
            setChoosing(true);
            focusOn('dossier-picker-title');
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
            focusOn('dossier-ai-title');
          }}
        >
          Que lo prepare la IA
        </button>
      </div>
      {choosing ? (
        <CatalogPicker
          onPick={onPick}
          onCancel={() => {
            setChoosing(false);
            focusOn('dossier-from-catalog');
          }}
        />
      ) : null}
      {asking ? (
        <AiDraftPanel
          campaignId={campaignId}
          onDrafted={onDrafted}
          onCancel={() => {
            setAsking(false);
            focusOn('dossier-from-ai');
          }}
        />
      ) : null}
    </section>
  );
}
