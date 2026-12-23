import type {
  EditorAction,
  ItemSection,
} from '../../../application/campaign/dossier/dossierEditor';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { DossierIssue } from '../../../domain/campaign/dossier/parseDossier';
import type { Place } from './DossierIndex';
import type { LiveErrors } from './SectionEditor';

export type Card = { section: ItemSection; id: string };

/** What every part of the editor works with: the dossier as it is written and the ways to act on it. */
export type Desk = {
  draft: Dossier;
  /** It is being saved, so nothing can be changed. */
  busy: boolean;
  issue: DossierIssue | null;
  live: LiveErrors;
  change(action: EditorAction): void;
  /** Says it to whoever cannot see the change. */
  announce(text: string): void;
  focusOn(id: string): void;
  /** Goes to a place of the page, opening the card it is in. */
  go(place: Place, focusId: string, card?: Card): void;
};

export const newId = (): string => crypto.randomUUID();
