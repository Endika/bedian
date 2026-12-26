import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { compactDossier, placeInNotes } from '../../../domain/campaign/dossier/parseDossier';
import { isObject } from '../../../domain/shared/schema';
import { type DraftStorage, guarded } from '../../shared/draftStorage';
import { ITEM_FIELDS, ITEM_SECTIONS, NO_LINKS } from './dossierEditor';

export type DossierDraft = { dossier: Dossier; baseVersion: number };

const KEY_PREFIX = 'bedian.dossierDraft.v1';

export const dossierDraftPrefix = (ownerId: string): string => `${KEY_PREFIX}.${ownerId}.`;

type Envelope = { campaignId: string; ownerId: string; baseVersion: number; dossier: unknown };

const hasTexts = (value: unknown, names: readonly string[]): value is Record<string, string> =>
  isObject(value) && names.every((name) => typeof value[name] === 'string');

const isNullableText = (value: unknown) => value === null || typeof value === 'string';
const isList = (check: (entry: unknown) => boolean) => (value: unknown) =>
  Array.isArray(value) && value.every(check);
const isFoe = (value: unknown) =>
  isObject(value) &&
  typeof value.monsterId === 'string' &&
  typeof value.count === 'number' &&
  ['undefined', 'string'].includes(typeof value.name);

const isIdList = isList((id) => typeof id === 'string');

const LINK_SHAPES: Record<string, (value: unknown) => boolean> = {
  placeIds: isIdList,
  npcIds: isIdList,
  treasureIds: isIdList,
  mapId: isNullableText,
  placeId: isNullableText,
  foeList: isList(isFoe),
};

/** A draft from before links has none; null when one is malformed. */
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
 * What cannot be read back (corrupt, another person or campaign) is ignored, and a storage that
 * refuses must not crash.
 */
export type DossierDraftStore = {
  load(campaignId: string): DossierDraft | null;
  /** False when the browser refused it or has no storage. */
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
