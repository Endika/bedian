import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { compactDossier, placeInNotes } from '../../../domain/campaign/dossier/parseDossier';
import { type DraftStorage, guarded } from '../../shared/draftStorage';
import { ITEM_FIELDS, ITEM_SECTIONS, NO_LINKS } from './dossierEditor';

/** What the editor keeps between visits: the dossier as written, even if not yet valid, and the version it started from. */
export type DossierDraft = { dossier: Dossier; baseVersion: number };

const KEY_PREFIX = 'bedian.dossierDraft.v1';

export const dossierDraftPrefix = (ownerId: string): string => `${KEY_PREFIX}.${ownerId}.`;

type Envelope = { campaignId: string; ownerId: string; baseVersion: number; dossier: unknown };

// An array passes here and fails every check of the fields that follows.
const isObject = (value: unknown): value is Record<string, unknown> => value instanceof Object;

const hasTexts = (value: unknown, names: readonly string[]): value is Record<string, string> =>
  isObject(value) && names.every((name) => typeof value[name] === 'string');

const isNullableText = (value: unknown) => value === null || typeof value === 'string';
const isList = (check: (entry: unknown) => boolean) => (value: unknown) =>
  Array.isArray(value) && value.every(check);
const isFoe = (value: unknown) =>
  isObject(value) && typeof value.monsterId === 'string' && typeof value.count === 'number';

const isIdList = isList((id) => typeof id === 'string');

/** What a draft may hold in each link, as the editor keeps them: the checks are of shape, the limits are `parseDossier`'s. */
const LINK_SHAPES: Record<string, (value: unknown) => boolean> = {
  placeIds: isIdList,
  npcIds: isIdList,
  treasureIds: isIdList,
  mapId: isNullableText,
  placeId: isNullableText,
  foeList: isList(isFoe),
};

/** The links of an item as the draft holds them: a draft from before they existed has none, which reads as none; null when one is not what it should be. */
function readLinks(
  section: (typeof ITEM_SECTIONS)[number],
  item: Record<string, unknown>,
): Record<string, unknown> | null {
  const links: Record<string, unknown> = {};
  for (const [name, none] of Object.entries(NO_LINKS[section])) {
    const value = item[name] === undefined ? none : item[name];
    if (!LINK_SHAPES[name]!(value)) return null;
    links[name] = value;
  }
  return links;
}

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
    const written = (value as Record<string, unknown>)[section];
    if (!Array.isArray(written)) return null;
    const list: unknown[] =
      section === 'encounters'
        ? written.map((item) => (isObject(item) ? placeInNotes(item) : item))
        : written;
    if (!list.every((item) => hasTexts(item, names))) return null;
    const items = list.map((item) => {
      const links = readLinks(section, item);
      return links && { ...pick(item, names), ...links };
    });
    if (items.includes(null)) return null;
    dossier[section] = items;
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
      const envelope: Envelope = {
        campaignId,
        ownerId,
        baseVersion: draft.baseVersion,
        dossier: compactDossier(draft.dossier),
      };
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
