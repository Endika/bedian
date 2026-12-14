import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { type DraftStorage, guarded } from '../../shared/draftStorage';
import { ITEM_FIELDS, ITEM_SECTIONS } from './dossierEditor';

/** What the editor keeps between visits: the dossier as written, even if not yet valid, and the version it started from. */
export type DossierDraft = { dossier: Dossier; baseVersion: number };

const KEY_PREFIX = 'bedian.dossierDraft.v1';

export const dossierDraftPrefix = (ownerId: string): string => `${KEY_PREFIX}.${ownerId}.`;

type Envelope = { campaignId: string; ownerId: string; baseVersion: number; dossier: Dossier };

// An array passes here and fails every check of the fields that follows.
const isObject = (value: unknown): value is Record<string, unknown> => value instanceof Object;

const hasTexts = (value: unknown, names: readonly string[]): value is Record<string, string> =>
  isObject(value) && names.every((name) => typeof value[name] === 'string');

function pick(value: Record<string, string>, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((name) => [name, value[name] as string]));
}

/** The dossier a draft holds, with only the fields it knows, or null when it is not one. */
function readDossier(value: unknown): Dossier | null {
  if (!hasTexts(value, ['title', 'premise', 'hook'])) return null;
  const dossier: Record<string, unknown> = {
    title: value.title,
    premise: value.premise,
    hook: value.hook,
  };
  for (const section of ITEM_SECTIONS) {
    const names = ['id', ...ITEM_FIELDS[section]];
    const list = (value as Record<string, unknown>)[section];
    if (!Array.isArray(list) || !list.every((item) => hasTexts(item, names))) return null;
    dossier[section] = list.map((item) => pick(item, names));
  }
  return dossier as Dossier;
}

/**
 * The local draft of the dossier of each campaign of one person, in the storage of the browser.
 * What cannot be read back (corrupt, from another person or campaign) is ignored as if it were not
 * there, and a storage that refuses is not a reason to crash.
 */
export type DossierDraftStore = {
  load(campaignId: string): DossierDraft | null;
  /** Whether the draft was kept: false when the browser refused it or has no storage. */
  save(campaignId: string, draft: DossierDraft): boolean;
  clear(campaignId: string): void;
};

export function createDossierDraftStore(
  storage: DraftStorage | null,
  ownerId: string,
): DossierDraftStore {
  const attempt = guarded(storage);
  const keyOf = (campaignId: string) => `${dossierDraftPrefix(ownerId)}${campaignId}`;

  return {
    load(campaignId) {
      const text = attempt((target) => target.getItem(keyOf(campaignId)), null);
      // Stryker disable next-line ConditionalExpression: equivalent, JSON.parse(null) is null, which isObject refuses just the same
      if (text === null) return null;
      let envelope: unknown;
      try {
        envelope = JSON.parse(text);
      } catch {
        // Text that is not JSON leaves no envelope, which isObject refuses below.
      }
      if (
        !isObject(envelope) ||
        envelope.campaignId !== campaignId ||
        envelope.ownerId !== ownerId ||
        !Number.isInteger(envelope.baseVersion) ||
        (envelope.baseVersion as number) < 0
      ) {
        return null;
      }
      const dossier = readDossier(envelope.dossier);
      return dossier ? { dossier, baseVersion: envelope.baseVersion as number } : null;
    },

    save(campaignId, draft) {
      const envelope: Envelope = { campaignId, ownerId, ...draft };
      return attempt((target) => {
        target.setItem(keyOf(campaignId), JSON.stringify(envelope));
        return true;
      }, false);
    },

    clear(campaignId) {
      attempt((target) => target.removeItem(keyOf(campaignId)), undefined);
    },
  };
}
