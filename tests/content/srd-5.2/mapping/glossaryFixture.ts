import type { Glossary } from '../../../../src/content/srd-5.2/mapping/glossary';

/** A small Spanish glossary that covers the ids used by the mapping tests. */
const gendered = (masculine: string, feminine = masculine, neutral = masculine) => ({
  masculine,
  feminine,
  neutral,
});

export function makeGlossary(): Glossary {
  return {
    abilities: {
      str: { name: 'Fuerza', abbreviation: 'Fue' },
      dex: { name: 'Destreza', abbreviation: 'Des' },
    },
    skills: { acrobatics: { name: 'Acrobacias' }, athletics: { name: 'Atletismo' } },
    languages: {
      common: { name: 'Común' },
      'common-sign-language': { name: 'Lengua de signos común' },
      draconic: { name: 'Dracónico' },
      dwarvish: { name: 'Enano' },
      elvish: { name: 'Elfo' },
      giant: { name: 'Gigante' },
      gnomish: { name: 'Gnomo' },
      goblin: { name: 'Goblin' },
      halfling: { name: 'Mediano' },
      orc: { name: 'Orco' },
      abyssal: { name: 'Abisal' },
      druidic: { name: 'Druídico' },
    },
    currencies: {
      cp: { name: 'Pieza de cobre', abbreviation: 'pc' },
      sp: { name: 'Pieza de plata', abbreviation: 'pp' },
      ep: { name: 'Pieza de electro', abbreviation: 'pe' },
      gp: { name: 'Pieza de oro', abbreviation: 'po' },
      pp: { name: 'Pieza de platino', abbreviation: 'ppt' },
    },
    species: {
      dwarf: { name: 'Enano' },
      human: { name: 'Humano' },
      dragonborn: { name: 'Dracónido' },
      elf: { name: 'Elfo' },
      gnome: { name: 'Gnomo' },
      goliath: { name: 'Goliat' },
      tiefling: { name: 'Tiefling' },
      fae: { name: 'Fae' },
    },
    traits: {
      'darkvision-120': { name: 'Visión en la oscuridad', description: 'Hasta 36 m.' },
      'darkvision-60': { name: 'Visión en la oscuridad', description: 'Hasta 18 m.' },
      skillful: { name: 'Diestro', description: 'Una habilidad.' },
      versatile: { name: 'Versátil', description: 'Una dote.' },
      'keen-senses': { name: 'Sentidos agudos', description: 'Una habilidad.' },
      'draconic-ancestry': { name: 'Linaje dracónico', description: 'Un dragón.' },
      'draconic-breath-weapon': { name: 'Ataque de aliento', description: 'Un cono.' },
      'draconic-damage-resistance': { name: 'Resistencia al daño', description: 'Resistes.' },
      'draconic-flight': { name: 'Vuelo dracónico', description: 'Alas.' },
      'elven-lineage': { name: 'Linaje élfico', description: 'Un linaje.' },
      'gnomish-lineage': { name: 'Linaje gnomo', description: 'Un linaje.' },
      'giant-ancestry': { name: 'Linaje gigante', description: 'Un gigante.' },
      'fiendish-legacy': { name: 'Legado infernal', description: 'Un legado.' },
      'fae-lineage': { name: 'Linaje fae', description: 'Un linaje.' },
      luck: { name: 'Fortuna', description: 'Repite.' },
    },
    lineages: {
      'elven-lineage-drow': { name: 'Drow', description: 'Oscuridad.' },
      'draconic-ancestor-black': { name: 'Negro', description: 'Ácido.' },
      'gnomish-lineage-rock-gnome': { name: 'Gnomo de las rocas', description: 'Trucos.' },
      'giant-ancestry-fires-burn': { name: 'Abrasión del fuego', description: 'Fuego.' },
      'fiendish-legacy-abyssal': { name: 'Abisal', description: 'Veneno.' },
      'fae-lineage-dusk': { name: 'Crepúsculo', description: 'Sombra.' },
    },
    backgrounds: { acolyte: { name: 'Acólito' }, soldier: { name: 'Soldado' } },
    feats: {
      alert: { name: 'Alerta', description: 'Iniciativa.' },
      grappler: { name: 'Apresador', description: 'Presas.' },
      archery: { name: 'Tiro con arco', description: 'Más puntería.' },
      skilled: { name: 'Habilidoso', description: 'Tres competencias.' },
      mystery: { name: 'Misterio', description: 'Algo.' },
    },
    items: {
      dagger: { name: 'Daga' },
      longsword: { name: 'Espada larga' },
      longbow: { name: 'Arco largo' },
      javelin: { name: 'Jabalina' },
      arrows: { name: 'Flechas' },
      'chain-mail': { name: 'Cota de malla' },
      'leather-armor': { name: 'Armadura de cuero' },
      'hide-armor': { name: 'Armadura de pieles' },
      breastplate: { name: 'Coraza' },
      shield: { name: 'Escudo' },
      rope: { name: 'Cuerda' },
      book: { name: 'Libro' },
      robe: { name: 'Túnica' },
      parchment: { name: 'Pergamino' },
      dice: { name: 'Dados' },
      'calligraphers-supplies': { name: 'Suministros de calígrafo' },
      oddity: { name: 'Rareza' },
      barrier: { name: 'Barrera' },
    },
    itemCategories: {
      'adventuring-gear': { name: 'Equipo de aventureros' },
      weapons: { name: 'Armas' },
      'gaming-sets': { name: 'Juegos' },
    },
    itemNotes: {
      Prayers: { name: 'de oraciones' },
      'Druidic Focus': { name: 'canalizador druídico' },
      'Arcane Focus': { name: 'canalizador arcano' },
      'Occult Lore': { name: 'de conocimiento oculto' },
    },
    weaponProperties: {
      finesse: { name: 'Sutil', description: 'Fuerza o Destreza.' },
      light: { name: 'Ligera', description: 'Ataque extra.' },
    },
    weaponMasteries: {
      sap: { name: 'Debilitar', description: 'Desventaja.' },
      vex: { name: 'Molestar', description: 'Ventaja.' },
    },
    spellRanges: {
      Self: { name: 'Lanzador' },
      Sight: { name: 'Vista' },
      Special: { name: 'Especial' },
      Touch: { name: 'Toque' },
      Unlimited: { name: 'Ilimitado' },
    },
    spellDurations: {
      Instantaneous: { name: 'Instantáneo' },
      Special: { name: 'Especial' },
      'Until dispelled': { name: 'Hasta que sea disipado' },
      'Until dispelled or triggered': { name: 'Hasta que sea disipado o se active' },
    },
    spellSchools: {
      abjuration: { name: 'Abjuración' },
      conjuration: { name: 'Conjuración' },
      divination: { name: 'Adivinación' },
      enchantment: { name: 'Encantamiento' },
      evocation: { name: 'Evocación' },
      illusion: { name: 'Ilusionismo' },
      necromancy: { name: 'Nigromancia' },
      transmutation: { name: 'Transmutación' },
    },
    spells: {
      'fire-bolt': {
        name: 'Descarga de fuego',
        description: 'Lanzas fuego.\nOtro párrafo.',
        higherLevel: 'Más daño.',
      },
      'magic-missile': { name: 'Proyectil mágico', description: 'Tres dardos.' },
      shield: {
        name: 'Escudo',
        castingTime: 'Reacción, que llevas a cabo cuando te aciertan',
        description: 'Una barrera.',
      },
      fireball: {
        name: 'Bola de fuego',
        material: 'una pelota de guano',
        description: 'Una ráfaga.',
        higherLevel: 'El daño aumenta.',
      },
      guidance: { name: 'Guía', description: 'Un toque.' },
      wish: { name: 'Deseo', description: 'Un deseo.' },
    },
    classes: {
      barbarian: { name: gendered('Bárbaro', 'Bárbara', 'Bárbare') },
      bard: { name: gendered('Bardo', 'Barda', 'Barde') },
      wizard: { name: gendered('Mago', 'Maga', 'Mague') },
    },
    subclasses: { 'path-of-the-berserker': { name: gendered('Senda del berserker') } },
    classFeatures: {
      'barbarian-rage': { name: 'Furia', description: 'Te enfureces.' },
      'barbarian-subclass': { name: 'Subclase de bárbaro', description: 'Eliges subclase.' },
      'barbarian-ability-score-improvement': {
        name: 'Mejora de característica',
        description: 'Una dote.',
      },
      'barbarian-brutal-strike': { name: 'Golpe brutal', description: 'Daño adicional.' },
      'barbarian-unarmored-defense': {
        name: 'Defensa sin armadura',
        description: 'CA 10 + Des + Con.',
      },
      'berserker-frenzy': { name: 'Frenesí', description: 'Más daño.' },
    },
    featureOptions: {
      protector: { name: 'Protector', description: 'Combate.' },
      thaumaturge: { name: 'Taumaturgo', description: 'Truco.' },
      'blessed-warrior': { name: 'Guerrero bendito', description: 'Dos trucos.' },
    },
    progressions: {
      rages: { name: 'N.º de furias' },
      'rage-damage': { name: 'Daño por furia' },
      'eldritch-invocations': { name: 'Invocaciones' },
    },
  };
}

export function without(glossary: Glossary, group: keyof Glossary, id: string): Glossary {
  const { [id]: _removed, ...rest } = glossary[group] as Record<string, unknown>;
  return { ...glossary, [group]: rest } as Glossary;
}
