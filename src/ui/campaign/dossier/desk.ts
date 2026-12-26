import type {
  EditorAction,
  ItemSection,
} from '../../../application/campaign/dossier/dossierEditor';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { DossierIssue } from '../../../domain/campaign/dossier/parseDossier';
import type { Place } from './DossierIndex';
import type { LiveErrors } from './SectionEditor';

export type Card = { section: ItemSection; id: string };

export type Desk = {
  draft: Dossier;
  busy: boolean;
  issue: DossierIssue | null;
  live: LiveErrors;
  change(action: EditorAction): void;
  /** Announces to those who cannot see the change. */
  announce(text: string): void;
  focusOn(id: string): void;
  go(place: Place, focusId: string, card?: Card): void;
};

export const newId = (): string => crypto.randomUUID();
