// Generated from src/domain/character/defaultPortrait.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GrammaticalGender } from './Character.ts';

const SPECIES: ReadonlyMap<string, string> = new Map(
  Object.entries({
    dragonborn: 'draconido',
    dwarf: 'enano',
    elf: 'elfo',
    gnome: 'gnomo',
    goliath: 'goliat',
    halfling: 'mediano',
    human: 'humano',
    orc: 'orco',
    tiefling: 'tiefling',
  }),
);

const GENDERS: Readonly<Record<GrammaticalGender, string>> = {
  feminine: 'f',
  masculine: 'm',
  neutral: 'nb',
};

const STYLES: ReadonlyMap<string, string> = new Map(
  Object.entries({
    barbarian: 'combatiente',
    fighter: 'combatiente',
    monk: 'combatiente',
    wizard: 'magico',
    sorcerer: 'magico',
    warlock: 'magico',
    bard: 'magico',
    cleric: 'sagrado',
    paladin: 'sagrado',
    ranger: 'explorador',
    rogue: 'explorador',
    druid: 'explorador',
  }),
);

const FALLBACK_STYLE = 'combatiente';

/** The file names, without extension, of every stock portrait of a character. */
export const STOCK_PORTRAITS: readonly string[] = [...SPECIES.values()].flatMap((species) =>
  Object.values(GENDERS).flatMap((gender) =>
    [...new Set(STYLES.values())].map((style) => `${species}-${gender}-${style}`),
  ),
);

/** What picks the stock portrait of a character: its species, how it is spoken of and its first class. */
export type PortraitLook = {
  speciesId: string;
  gender: GrammaticalGender | null;
  classId: string | null;
};

/** The file name, without extension, of the stock portrait of a character; null for a species that has none. */
export function defaultPortraitKey({ speciesId, gender, classId }: PortraitLook): string | null {
  const species = SPECIES.get(speciesId);
  if (species === undefined) return null;
  const style = (classId && STYLES.get(classId)) || FALLBACK_STYLE;
  return `${species}-${GENDERS[gender ?? 'neutral']}-${style}`;
}

type Sheet = {
  speciesId: string;
  grammaticalGender: GrammaticalGender;
  classes: readonly { classId: string }[];
};

/** The stock portrait of a character as its sheet stands: it follows its first class. */
export const defaultPortraitOf = (sheet: Sheet): string | null =>
  defaultPortraitKey({
    speciesId: sheet.speciesId,
    gender: sheet.grammaticalGender,
    classId: sheet.classes[0]?.classId ?? null,
  });
