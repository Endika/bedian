import { PEOPLE_PORTRAITS } from '../../../content/people/portraits';
import { CREATURE_STOCK, hasIllustration } from '../../../domain/board/creaturePortrait';
import { STOCK_PORTRAITS } from '../../../domain/character/defaultPortrait';

export const COVER_GROUPS = [
  { id: 'people', name: 'Gente' },
  { id: 'creatures', name: 'Criaturas' },
  { id: 'adventurers', name: 'Aventureros' },
] as const;

export type CoverGroup = (typeof COVER_GROUPS)[number]['id'];

/** A portrait a disguise may show: its name in stock, what it shows, and how to call who wears it. */
export type CoverOption = { id: string; name: string; called: string };

const SPECIES: Readonly<Record<string, string>> = {
  draconido: 'Dracónido',
  elfo: 'Elfo',
  enano: 'Enano',
  gnomo: 'Gnomo',
  goliat: 'Goliat',
  humano: 'Humano',
  mediano: 'Mediano',
  orco: 'Orco',
  tiefling: 'Tiefling',
};
const GENDERS: Readonly<Record<string, string>> = { f: 'femenino', m: 'masculino', nb: 'neutro' };
const STYLES: Readonly<Record<string, string>> = {
  combatiente: 'de combate',
  magico: 'de magia',
  sagrado: 'de fe',
  explorador: 'de exploración',
};

const PEOPLE: readonly CoverOption[] = PEOPLE_PORTRAITS.map(({ id, name }) => ({
  id,
  name,
  called: name,
}));

const ADVENTURERS: readonly CoverOption[] = STOCK_PORTRAITS.map((id) => {
  const [species, gender, style] = id.split('-') as [string, string, string];
  const called = SPECIES[species] as string;
  return { id, name: `${called}, ${GENDERS[gender]}, ${STYLES[style]}`, called };
});

/** The portraits of a group, given the creatures of the bestiary, whose names the stock does not know. */
export function coverOptions(
  group: CoverGroup,
  creatures: readonly { id: string; name: string }[],
): readonly CoverOption[] {
  if (group === 'people') return PEOPLE;
  if (group === 'adventurers') return ADVENTURERS;
  return creatures
    .filter(({ id }) => hasIllustration(id))
    .map(({ id, name }) => ({ id: `${CREATURE_STOCK}${id}`, name, called: name }));
}

/** The group to open the gallery at: the one of the portrait worn, and people when there is none. */
export const coverGroupOf = (portrait: string | null): CoverGroup => {
  if (portrait?.startsWith(CREATURE_STOCK)) return 'creatures';
  return ADVENTURERS.some(({ id }) => id === portrait) ? 'adventurers' : 'people';
};
