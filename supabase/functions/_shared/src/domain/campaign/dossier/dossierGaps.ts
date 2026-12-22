// Generated from src/domain/campaign/dossier/dossierGaps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier, DossierEncounter } from './Dossier.ts';
import { DOSSIER_SECTIONS } from './parseDossier.ts';

export type DossierSection = keyof typeof DOSSIER_SECTIONS;

export const DOSSIER_SECTION_NAMES = Object.keys(DOSSIER_SECTIONS) as readonly DossierSection[];

/** What an item has blank or linked to nothing; `item` is null for the texts of the dossier itself. */
export type DossierGap = {
  item: { section: DossierSection; id: string } | null;
  fields: readonly string[];
};

/** The links that can be completed. The map of a place is not one: only a person picks it. */
const LINK_FIELDS: Partial<Record<DossierSection, readonly string[]>> = {
  scenes: ['placeIds', 'npcIds', 'treasureIds'],
  encounters: ['placeId'],
};

/** Whether a text or a link of a dossier says nothing. */
export const isBlank = (value: unknown): boolean =>
  value === null || (typeof value === 'string' ? value.trim() : (value as unknown[])).length === 0;

/** What a dossier has yet to say, in its order. An encounter with creatures in its list lacks no foes. */
export function dossierGaps(dossier: Dossier): DossierGap[] {
  const gaps: DossierGap[] = [
    {
      item: null,
      fields: (['title', 'premise', 'hook'] as const).filter((field) => isBlank(dossier[field])),
    },
    ...DOSSIER_SECTION_NAMES.flatMap((section) =>
      dossier[section].map((item) => ({
        item: { section, id: item.id },
        fields: [
          ...Object.keys(DOSSIER_SECTIONS[section].fields),
          ...(LINK_FIELDS[section] ?? []),
        ].filter(
          (field) =>
            isBlank(item[field as keyof typeof item]) &&
            !(field === 'foes' && (item as DossierEncounter).foeList.length > 0),
        ),
      })),
    ),
  ];
  return gaps.filter((gap) => gap.fields.length > 0);
}
