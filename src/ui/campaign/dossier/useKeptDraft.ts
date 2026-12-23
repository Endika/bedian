import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createDossierDraftStore } from '../../../application/campaign/dossier/dossierDraftStore';
import { browserStorage } from '../../../application/shared/storage';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';

type Options = {
  campaignId: string;
  userId: string;
  opened: Dossier;
  draft: Dossier;
  dirty: boolean;
  version: number;
};

/** What is written and not saved, kept in this browser, and what was left from the last time. */
export function useKeptDraft({ campaignId, userId, opened, draft, dirty, version }: Options) {
  const drafts = useMemo(() => createDossierDraftStore(browserStorage(), userId), [userId]);
  const [offered, setOffered] = useState(() => drafts.load(campaignId));
  const [kept, setKept] = useState(true);
  /** The dossier as it was opened or last saved: a draft that says the same is not kept. */
  const baseline = useRef(opened);

  useEffect(() => {
    if (offered !== null) return;
    if (dirty && JSON.stringify(draft) !== JSON.stringify(baseline.current))
      setKept(drafts.save(campaignId, { dossier: draft, baseVersion: version }));
    else drafts.clear(campaignId);
  }, [offered, dirty, draft, version, drafts, campaignId]);

  return {
    /** What was left unsaved the last time, while nobody has said what to do with it. */
    offered,
    /** Whether the browser lets the draft be kept. */
    kept,
    settle: () => setOffered(null),
    clear: () => drafts.clear(campaignId),
    savedAs(dossier: Dossier) {
      baseline.current = dossier;
    },
  };
}
