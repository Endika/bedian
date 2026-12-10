import { expect, test } from 'vitest';
import { applyCriteria, type Criteria } from '../../../src/application/compendium/criteria';
import {
  backgroundListing,
  classListing,
  equipmentListing,
  featListing,
  type ListEntry,
  type Listing,
  magicItemListing,
  monsterListing,
  ruleListing,
  speciesListing,
  spellListing,
} from '../../../src/application/compendium/listings';
import {
  backgrounds,
  classBook,
  equipmentBook,
  feats,
  lookups,
  magicItemBook,
  monsterBook,
  ruleBook,
  species,
  spellBook,
} from '../../fakes/compendiumData';

function run<E extends ListEntry>(listing: Listing<E>, values: Record<string, string>, query = '') {
  const criteria: Criteria = { query, values };
  return applyCriteria(listing.entries, listing.facets, criteria).map((entry) => entry.id);
}

function facet<E extends ListEntry>(listing: Listing<E>, key: string) {
  const found = listing.facets.find((candidate) => candidate.key === key);
  if (!found) throw new Error(`no facet ${key}`);
  return found;
}

test('spells are sorted by Spanish name and say what they are', () => {
  const listing = spellListing(spellBook);
  expect(listing.entries.map((entry) => entry.name)).toEqual([
    'Bola de fuego',
    'Detectar magia',
    'Inmovilizar persona',
    'Mensaje',
    'Salpicadura ácida',
  ]);
  const [fireball] = listing.entries;
  expect(fireball).toMatchObject({
    id: 'fireball',
    path: '/compendio/conjuros/fireball',
    summary: 'Evocación de nivel 3 · Hechicero, Mago',
  });
  expect(listing.entries.find((entry) => entry.id === 'acid-splash')?.summary).toBe(
    'Truco de evocación · Hechicero, Mago',
  );
});

test('spell facets', () => {
  const listing = spellListing(spellBook);
  expect(listing.facets.map((f) => f.key)).toEqual([
    'nivel',
    'escuela',
    'clase',
    'concentracion',
    'ritual',
  ]);
  expect(facet(listing, 'nivel').options.map((o) => o.label)).toEqual([
    'Trucos',
    'Nivel 1',
    'Nivel 2',
    'Nivel 3',
    'Nivel 4',
    'Nivel 5',
    'Nivel 6',
    'Nivel 7',
    'Nivel 8',
    'Nivel 9',
  ]);
  expect(run(listing, { nivel: '0' })).toEqual(['message', 'acid-splash']);
  expect(run(listing, { nivel: '3' })).toEqual(['fireball']);
  expect(facet(listing, 'escuela').options.map((o) => o.label)).toEqual([
    'Abjuración',
    'Adivinación',
    'Encantamiento',
    'Evocación',
    'Transmutación',
  ]);
  expect(run(listing, { escuela: 'divination' })).toEqual(['detect-magic']);
  expect(facet(listing, 'clase').options.map((o) => o.label)).toEqual([
    'Bardo',
    'Clérigo',
    'Hechicero',
    'Mago',
  ]);
  expect(run(listing, { clase: 'cleric' })).toEqual(['detect-magic']);
  expect(run(listing, { clase: 'bard' })).toEqual(['detect-magic', 'hold-person', 'message']);
  expect(run(listing, { concentracion: '1' })).toEqual(['detect-magic', 'hold-person']);
  expect(run(listing, { ritual: '1' })).toEqual(['detect-magic']);
  expect(run(listing, { nivel: '1', clase: 'wizard', concentracion: '1', ritual: '1' })).toEqual([
    'detect-magic',
  ]);
  expect(run(listing, { nivel: '2', ritual: '1' })).toEqual([]);
  expect(run(listing, {}, 'ACIDA')).toEqual(['acid-splash']);
});

test('monsters list their challenge, type and size', () => {
  const listing = monsterListing(monsterBook);
  expect(listing.entries.map((entry) => entry.name)).toEqual([
    'Aboleth',
    'Bandido',
    'Dragón rojo adulto',
    'Enjambre de murciélagos',
    'Goblin',
  ]);
  expect(listing.entries.map((entry) => entry.summary)).toEqual([
    'VD 10 · Aberración Grande',
    'VD 1/8 · Humanoide Mediano o Pequeño',
    'VD 17 · Dragón Enorme',
    'VD 1/4 · Bestia Grande',
    'VD 1/4 · Humanoide Pequeño',
  ]);
  expect(listing.entries[2]?.path).toBe('/compendio/bestiario/adult-red-dragon');
});

test('monster facets', () => {
  const listing = monsterListing(monsterBook);
  const ratings = facet(listing, 'vdmin').options;
  expect(ratings.map((o) => o.label).slice(0, 6)).toEqual(['0', '1/8', '1/4', '1/2', '1', '2']);
  expect(ratings.at(-1)).toEqual({ value: '30', label: '30' });
  expect(ratings).toHaveLength(34);
  expect(facet(listing, 'vdmax').options).toBe(ratings);
  expect(run(listing, { vdmin: '10' })).toEqual(['aboleth', 'adult-red-dragon']);
  expect(run(listing, { vdmin: '0.25' })).toEqual([
    'aboleth',
    'adult-red-dragon',
    'swarm-of-bats',
    'goblin',
  ]);
  expect(run(listing, { vdmax: '0.25' })).toEqual(['bandit', 'swarm-of-bats', 'goblin']);
  expect(run(listing, { vdmax: '0.125' })).toEqual(['bandit']);
  expect(run(listing, { vdmin: '0.25', vdmax: '10' })).toEqual([
    'aboleth',
    'swarm-of-bats',
    'goblin',
  ]);
  expect(facet(listing, 'tipo').options.map((o) => o.label)).toEqual([
    'Aberración',
    'Bestia',
    'Dragón',
    'Humanoide',
  ]);
  expect(run(listing, { tipo: 'humanoid' })).toEqual(['bandit', 'goblin']);
  expect(facet(listing, 'tamano').options.map((o) => o.value)).toEqual([
    'tiny',
    'small',
    'medium',
    'large',
    'huge',
  ]);
  expect(run(listing, { tamano: 'small' })).toEqual(['bandit', 'goblin']);
  expect(run(listing, { tamano: 'medium' })).toEqual(['bandit']);
});

test('magic items say their category, rarity and attunement', () => {
  const listing = magicItemListing(magicItemBook);
  expect(listing.entries.map((entry) => entry.summary)).toEqual([
    'Arma · Rara',
    'Armadura · Rareza variable · Requiere sintonización',
    'Objeto maravilloso · Rara',
    'Arma · Muy rara · Requiere sintonización',
    'Varita · Rara · Requiere sintonización',
  ]);
  expect(listing.entries[1]?.path).toBe('/compendio/objetos-magicos/armor-plus');
});

test('magic item facets', () => {
  const listing = magicItemListing(magicItemBook);
  expect(run(listing, { rareza: 'rare' })).toEqual([
    'weapon-plus',
    'armor-plus',
    'bag-of-holding',
    'wand-of-wonder',
  ]);
  expect(run(listing, { rareza: 'very-rare' })).toEqual(['armor-plus', 'dwarven-thrower']);
  expect(run(listing, { rareza: 'varies' })).toEqual(['armor-plus']);
  expect(run(listing, { rareza: 'common' })).toEqual([]);
  expect(facet(listing, 'rareza').options.map((o) => o.label)).toEqual([
    'Común',
    'Rara',
    'Muy rara',
    'Rareza variable',
  ]);
  expect(facet(listing, 'categoria').options.map((o) => o.label)).toEqual([
    'Arma',
    'Armadura',
    'Objeto maravilloso',
    'Varita',
  ]);
  expect(run(listing, { categoria: 'weapon' })).toEqual(['weapon-plus', 'dwarven-thrower']);
  expect(run(listing, { sintonizacion: 'si' })).toEqual([
    'armor-plus',
    'dwarven-thrower',
    'wand-of-wonder',
  ]);
  expect(run(listing, { sintonizacion: 'no' })).toEqual(['weapon-plus', 'bag-of-holding']);
});

test('equipment joins weapons, armor, gear and poisons', () => {
  const listing = equipmentListing(equipmentBook);
  expect(listing.entries.map((entry) => [entry.name, entry.summary])).toEqual([
    ['Arco corto', 'Arma sencilla · 1d6 cortante · 25 po'],
    ['Armadura de cuero', 'Armadura · CA 11 · 1 po'],
    ['Coraza', 'Armadura · CA 14 · 1 po'],
    ['Cota de mallas', 'Armadura · CA 16 · 1 po'],
    ['Cuerda', 'Equipo de aventureros'],
    ['Escudo', 'Escudo · CA 2 · 1 po'],
    ['Flechas', 'Munición · 1 po'],
    ['Martillo de guerra', 'Arma marcial · 1d8 cortante · 15 po'],
    ['Veneno básico', 'Veneno (herida) · 100 po'],
  ]);
  expect(listing.entries[0]?.path).toBe('/compendio/equipo/shortbow');
});

test('equipment filters by category, poisons included', () => {
  const listing = equipmentListing(equipmentBook);
  const labels = facet(listing, 'categoria').options.map((o) => o.label);
  expect(labels).toContain('Venenos');
  expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'es')));
  expect(run(listing, { categoria: 'poisons' })).toEqual(['basic-poison']);
  expect(run(listing, { categoria: 'shields' })).toEqual(['shield']);
  expect(run(listing, { categoria: 'weapons' })).toEqual(['shortbow', 'warhammer']);
  expect(run(listing, { categoria: 'adventuring-gear' })).toEqual(['rope']);
});

test('feats filter by category', () => {
  const listing = featListing(feats);
  expect(listing.entries.map((entry) => [entry.name, entry.summary])).toEqual([
    ['Alerta', 'De origen'],
    ['Don de recuerdo', 'Don épico'],
    ['Mejora de característica', 'General'],
    ['Tiro con arco', 'Estilo de combate'],
  ]);
  expect(facet(listing, 'categoria').options).toEqual([
    { value: 'origin', label: 'De origen' },
    { value: 'general', label: 'General' },
    { value: 'fighting-style', label: 'Estilo de combate' },
    { value: 'epic-boon', label: 'Don épico' },
  ]);
  expect(run(listing, { categoria: 'epic-boon' })).toEqual(['boon-of-recall']);
  expect(run(listing, { categoria: 'general' })).toEqual(['ability-score-improvement']);
});

test('classes, species and backgrounds list without filters', () => {
  const classes = classListing(classBook.classes, lookups);
  expect(classes.facets).toEqual([]);
  expect(classes.entries.map((entry) => [entry.name, entry.summary, entry.path])).toEqual([
    ['Bárbaro', 'Dado de golpe d12 · Fuerza o Destreza', '/compendio/clases/barbarian'],
    ['Brujo', 'Dado de golpe d6 · Carisma', '/compendio/clases/warlock'],
    ['Mago', 'Dado de golpe d6 · Inteligencia y Sabiduría', '/compendio/clases/wizard'],
  ]);
  const kinds = speciesListing(species, lookups);
  expect(kinds.facets).toEqual([]);
  expect(kinds.entries.map((entry) => [entry.name, entry.summary, entry.path])).toEqual([
    ['Humano', 'Mediano · Velocidad 9 m', '/compendio/especies/human'],
    ['Tiefling', 'Mediano o Pequeño · Velocidad 9 m', '/compendio/especies/tiefling'],
  ]);
  const origins = backgroundListing(backgrounds, lookups);
  expect(origins.facets).toEqual([]);
  expect(origins.entries.map((entry) => [entry.name, entry.summary, entry.path])).toEqual([
    ['Acólito', 'Perspicacia, Religión', '/compendio/trasfondos/acolyte'],
    ['Ermitaño', 'Perspicacia, Religión', '/compendio/trasfondos/hermit'],
    ['Sabio', 'Conocimiento arcano, Religión', '/compendio/trasfondos/sage'],
  ]);
});

test('rules join the glossary and the chapters', () => {
  const listing = ruleListing(ruleBook);
  expect(listing.entries.map((entry) => [entry.name, entry.summary, entry.path])).toEqual([
    ['Agarrado', 'Estado', '/compendio/reglas/grappled'],
    ['Cómo jugar', 'Capítulo', '/compendio/capitulos/playing-the-game'],
    ['Competencia', 'Glosario', '/compendio/reglas/proficiency'],
    ['Derribado', 'Estado', '/compendio/reglas/prone'],
    ['El ritmo del juego', 'Cómo jugar', '/compendio/capitulos/the-rhythm-of-play'],
    ['Estado', 'Glosario', '/compendio/reglas/condition'],
    ['Las excepciones', 'El ritmo del juego', '/compendio/capitulos/exceptions'],
  ]);
});

test('rules filter by kind and family', () => {
  const listing = ruleListing(ruleBook);
  expect(facet(listing, 'tipo').options.map((o) => o.label)).toEqual(['Glosario', 'Capítulos']);
  expect(run(listing, { tipo: 'glosario' })).toEqual([
    'grappled',
    'proficiency',
    'prone',
    'condition',
  ]);
  expect(run(listing, { tipo: 'capitulos' })).toEqual([
    'playing-the-game',
    'the-rhythm-of-play',
    'exceptions',
  ]);
  expect(facet(listing, 'familia').options).toEqual([{ value: 'condition', label: 'Estado' }]);
  expect(run(listing, { familia: 'condition' })).toEqual(['grappled', 'prone']);
});

function definitions<E extends ListEntry>(listing: Listing<E>) {
  return listing.facets.map(({ key, label, options }) => ({ key, label, options }));
}

test('the spell filters are named and offer these options', () => {
  expect(definitions(spellListing(spellBook))).toStrictEqual([
    {
      key: 'nivel',
      label: 'Nivel',
      options: [
        { value: '0', label: 'Trucos' },
        { value: '1', label: 'Nivel 1' },
        { value: '2', label: 'Nivel 2' },
        { value: '3', label: 'Nivel 3' },
        { value: '4', label: 'Nivel 4' },
        { value: '5', label: 'Nivel 5' },
        { value: '6', label: 'Nivel 6' },
        { value: '7', label: 'Nivel 7' },
        { value: '8', label: 'Nivel 8' },
        { value: '9', label: 'Nivel 9' },
      ],
    },
    {
      key: 'escuela',
      label: 'Escuela',
      options: [
        { value: 'abjuration', label: 'Abjuración' },
        { value: 'divination', label: 'Adivinación' },
        { value: 'enchantment', label: 'Encantamiento' },
        { value: 'evocation', label: 'Evocación' },
        { value: 'transmutation', label: 'Transmutación' },
      ],
    },
    {
      key: 'clase',
      label: 'Clase',
      options: [
        { value: 'bard', label: 'Bardo' },
        { value: 'cleric', label: 'Clérigo' },
        { value: 'sorcerer', label: 'Hechicero' },
        { value: 'wizard', label: 'Mago' },
      ],
    },
    { key: 'concentracion', label: 'Concentración', options: [] },
    { key: 'ritual', label: 'Ritual', options: [] },
  ]);
});

test('the monster filters are named and offer these options', () => {
  const listing = monsterListing(monsterBook);
  const ratings = facet(listing, 'vdmin').options;
  expect(definitions(listing)).toStrictEqual([
    { key: 'vdmin', label: 'VD desde', options: ratings },
    { key: 'vdmax', label: 'VD hasta', options: ratings },
    {
      key: 'tipo',
      label: 'Tipo',
      options: [
        { value: 'aberration', label: 'Aberración' },
        { value: 'beast', label: 'Bestia' },
        { value: 'dragon', label: 'Dragón' },
        { value: 'humanoid', label: 'Humanoide' },
      ],
    },
    {
      key: 'tamano',
      label: 'Tamaño',
      options: [
        { value: 'tiny', label: 'Diminuto' },
        { value: 'small', label: 'Pequeño' },
        { value: 'medium', label: 'Mediano' },
        { value: 'large', label: 'Grande' },
        { value: 'huge', label: 'Enorme' },
      ],
    },
  ]);
});

test('the item filters are named and offer these options', () => {
  expect(definitions(magicItemListing(magicItemBook))).toStrictEqual([
    {
      key: 'rareza',
      label: 'Rareza',
      options: [
        { value: 'common', label: 'Común' },
        { value: 'rare', label: 'Rara' },
        { value: 'very-rare', label: 'Muy rara' },
        { value: 'varies', label: 'Rareza variable' },
      ],
    },
    {
      key: 'categoria',
      label: 'Categoría',
      options: [
        { value: 'weapon', label: 'Arma' },
        { value: 'armor', label: 'Armadura' },
        { value: 'wondrous-item', label: 'Objeto maravilloso' },
        { value: 'wand', label: 'Varita' },
      ],
    },
    {
      key: 'sintonizacion',
      label: 'Sintonización',
      options: [
        { value: 'si', label: 'La requieren' },
        { value: 'no', label: 'No la requieren' },
      ],
    },
  ]);
});

test('the eq filters are named and offer these options', () => {
  expect(definitions(equipmentListing(equipmentBook))).toStrictEqual([
    {
      key: 'categoria',
      label: 'Categoría',
      options: [
        { value: 'armor', label: 'Armaduras' },
        { value: 'weapons', label: 'Armas' },
        { value: 'simple-ranged-weapons', label: 'Armas a distancia sencillas' },
        { value: 'martial-melee-weapons', label: 'Armas cuerpo a cuerpo marciales' },
        { value: 'adventuring-gear', label: 'Equipo de aventureros' },
        { value: 'shields', label: 'Escudos' },
        { value: 'tools', label: 'Herramientas' },
        { value: 'ammunition', label: 'Munición' },
        { value: 'poisons', label: 'Venenos' },
      ],
    },
  ]);
});

test('the feat filters are named and offer these options', () => {
  expect(definitions(featListing(feats))).toStrictEqual([
    {
      key: 'categoria',
      label: 'Categoría',
      options: [
        { value: 'origin', label: 'De origen' },
        { value: 'general', label: 'General' },
        { value: 'fighting-style', label: 'Estilo de combate' },
        { value: 'epic-boon', label: 'Don épico' },
      ],
    },
  ]);
});

test('the rule filters are named and offer these options', () => {
  expect(definitions(ruleListing(ruleBook))).toStrictEqual([
    {
      key: 'tipo',
      label: 'Tipo',
      options: [
        { value: 'glosario', label: 'Glosario' },
        { value: 'capitulos', label: 'Capítulos' },
      ],
    },
    { key: 'familia', label: 'Familia', options: [{ value: 'condition', label: 'Estado' }] },
  ]);
});
