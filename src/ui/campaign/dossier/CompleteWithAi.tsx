import { useRef, useState } from 'preact/hooks';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { AiDraftPanel } from './AiDraftPanel';

const BUTTON_ID = 'dossier-complete';

type Props = {
  campaignId: string;
  inert: boolean;
  draft: Dossier;
  focusOn(id: string): void;
  /** Takes in the dossier the AI completed; `sent` is the one it was given. */
  onCompleted(completed: Dossier, sent: Dossier): Promise<void>;
};

/** Asks the AI to fill in what the dossier lacks. */
export function CompleteWithAi({ campaignId, inert, draft, focusOn, onCompleted }: Props) {
  const draftNow = useRef(draft);
  draftNow.current = draft;
  const [asking, setAsking] = useState(false);
  return (
    <div class="dossier-complete" inert={inert}>
      <button
        id={BUTTON_ID}
        class="button button-quiet"
        type="button"
        aria-expanded={asking}
        onClick={() => {
          setAsking(true);
          focusOn('dossier-ai-title');
        }}
      >
        Completar con la IA
      </button>
      {asking ? (
        <AiDraftPanel
          campaignId={campaignId}
          begun={() => draftNow.current}
          onDrafted={async (dossier, sent) => {
            await onCompleted(dossier, sent as Dossier);
            const inPanel = document.activeElement?.closest('.dossier-ai');
            setAsking(false);
            if (inPanel) focusOn(BUTTON_ID);
          }}
          onCancel={() => {
            setAsking(false);
            focusOn(BUTTON_ID);
          }}
        />
      ) : null}
    </div>
  );
}
