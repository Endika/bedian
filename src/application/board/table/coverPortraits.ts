import { CREATURE_STOCK, creatureStockName } from '../../../domain/board/creaturePortrait';
import { STOCK_PORTRAITS } from '../../../domain/character/defaultPortrait';
import type { Illustrations } from '../../assets/Illustrations';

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

const ADVENTURERS: readonly CoverOption[] = STOCK_PORTRAITS.map((id) => {
  const [species, gender, style] = id.split('-') as [string, string, string];
  const called = SPECIES[species] as string;
  return { id, name: `${called}, ${GENDERS[gender]}, ${STYLES[style]}`, called };
});

/** The portraits of a group, given the creatures of the bestiary, whose names the stock does not know. */
export function coverOptions(
  group: CoverGroup,
  creatures: readonly { id: string; name: string }[],
  illustrations: Pick<Illustrations, 'people' | 'creature'>,
): readonly CoverOption[] {
  if (group === 'people') {
    return illustrations.people.map(({ id, name }) => ({ id, name, called: name }));
  }
  if (group === 'adventurers') return ADVENTURERS;
  return creatures
    .filter(({ id }) => illustrations.creature(id) !== null)
    .map(({ id, name }) => ({ id: creatureStockName(id), name, called: name }));
}

/** The group to open the gallery at: the one of the portrait worn, and people when there is none. */
export const coverGroupOf = (portrait: string | null): CoverGroup => {
  if (portrait?.startsWith(CREATURE_STOCK)) return 'creatures';
  return ADVENTURERS.some(({ id }) => id === portrait) ? 'adventurers' : 'people';
};
