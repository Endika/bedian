import { describe, expect, test } from 'vitest';
import { classOf, disambiguate } from '../../../../src/application/character/wizard/catalogue';
import { clearedMessage } from '../../../../src/application/character/wizard/cleared';
import {
  chosenPackages,
  equipmentLabels,
  packagesOf,
} from '../../../../src/application/character/wizard/equipment';
import { backgroundOf } from '../../../../src/application/character/wizard/origin';
import { previewDraft } from '../../../../src/application/character/wizard/preview';
import { cantripsFromOthers } from '../../../../src/application/character/wizard/spells';
import { summaryFacts } from '../../../../src/application/character/wizard/summary';
import type { EquipmentPackage, Item, RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { fighterActions, play, profile, wizardActions } from './wizardHarness';

const factsOf = (actions: Parameters<typeof play>[0], on: RuleProfile = profile) => {
  const { draft } = play(actions);
  return summaryFacts(draft, on, previewDraft(draft, on));
};

const wizardStart = wizardActions.slice(0, 3);

describe('the facts of the sheet', () => {
  test('an empty draft says only the language everyone knows', () => {
    expect(factsOf([])).toEqual([['Idiomas', 'Común']]);
  });

  test('a fighter', () => {
    expect(factsOf(fighterActions)).toEqual([
      ['Salvaciones', 'Fuerza y Constitución'],
      ['Habilidades', 'Atletismo, Perspicacia, Intimidación, Sigilo y Supervivencia'],
      ['Herramientas', 'Dados'],
      ['Idiomas', 'Común, Elfo y Enano'],
      ['Dotes de origen', 'Atacante salvaje y Alerta'],
      ['Opciones de clase', 'Tiro con arco'],
      ['Maestrías con armas', 'Espadón, Mangual y Jabalina'],
      [
        'Equipo',
        'Cota de malla, Espadón, Mangual, Jabalina ×8, Paquete de explorador de mazmorras, Lanza, Arco corto, Flechas ×20, Dados, Útiles de sanador, Aljaba y Ropas de viaje',
      ],
      ['Monedas', '18 po'],
    ]);
  });

  test('a wizard, with its three lists of spells and the spells of its feat', () => {
    expect(factsOf(wizardActions)).toEqual([
      ['Salvaciones', 'Inteligencia y Sabiduría'],
      ['Habilidades', 'Conocimiento arcano, Historia, Perspicacia e Investigación'],
      ['Herramientas', 'Suministros de calígrafo'],
      ['Idiomas', 'Común, Elfo y Gnomo'],
      ['Dotes de origen', 'Iniciado en la magia'],
      [
        'Conjuros',
        'Trucos: Descarga de fuego, Luz y Mano de mago; Libro: Proyectil mágico, Escudo, Dormir, Detectar magia, Manos ardientes y Hechizar persona; Preparados: Proyectil mágico, Escudo, Dormir y Detectar magia; Iniciado en la magia: Rayo de escarcha, Agarre electrizante y Armadura de mago',
      ],
      [
        'Equipo',
        'Daga ×2, Bastón canalizador arcano, Túnica ×2, Libro de conjuros, Paquete de erudito, Bastón, Suministros de calígrafo, Libro de historia y Pergamino ×8',
      ],
      ['Monedas', '13 po'],
    ]);
  });

  test('only the lists of spells that hold something are told', () => {
    const cantrips = factsOf([
      ...wizardStart,
      { type: 'toggle-spell', list: 'cantripIds', id: 'light' },
    ]).find(([label]) => label === 'Conjuros');
    expect(cantrips).toEqual(['Conjuros', 'Trucos: Luz']);
    const prepared = factsOf([
      ...wizardStart,
      { type: 'toggle-spell', list: 'spellbookIds', id: 'sleep' },
    ]).find(([label]) => label === 'Conjuros');
    expect(prepared).toEqual(['Conjuros', 'Libro: Dormir']);
  });

  test('the alignment is told by its name', () => {
    expect(factsOf([{ type: 'set-alignment', alignmentId: 'lawful-good' }])).toEqual([
      ['Alineamiento', 'Legal bueno'],
      ['Idiomas', 'Común'],
    ]);
  });

  test('a tool the class grants by category is not a tool yet', () => {
    const picky = {
      ...profile,
      classes: profile.classes.map((klass) =>
        klass.id === 'fighter'
          ? {
              ...klass,
              toolProficiencies: {
                choices: [],
                granted: [{ categoryId: 'artisans-tools' }, { itemId: 'herbalism-kit' }],
              },
            }
          : klass,
      ),
    } as RuleProfile;
    const tools = factsOf([{ type: 'select-class', classId: 'fighter' }], picky).find(
      ([label]) => label === 'Herramientas',
    );
    expect(tools).toEqual(['Herramientas', 'Útiles de herborista']);
  });
});

describe('the spells and languages of the origin', () => {
  const only = (facts: ReturnType<typeof factsOf>, label: string) =>
    facts.find(([name]) => name === label);

  test('the cantrips the species gives are told, even for a class that does not cast', () => {
    const elf = [
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'elf' },
      { type: 'set-species-choice', choiceId: 'elven-lineage', optionId: 'elven-lineage-high-elf' },
    ] as const;
    expect(only(factsOf(elf), 'Conjuros')).toEqual([
      'Conjuros',
      'Trucos de la especie: Prestidigitación',
    ]);
    expect(only(factsOf(elf.slice(0, 2)), 'Conjuros')).toBeUndefined();
  });

  test('the languages of the features of level 1 are told, those of later levels are not', () => {
    const later = {
      ...profile,
      classes: profile.classes.map((klass) =>
        klass.id === 'fighter'
          ? {
              ...klass,
              features: [
                ...klass.features,
                {
                  ...(klass.features[0] as (typeof klass.features)[number]),
                  level: 2,
                  languageIds: ['elvish'],
                },
              ],
            }
          : klass,
      ),
    } as RuleProfile;
    const fighter = [{ type: 'select-class', classId: 'fighter' }] as const;
    expect(only(factsOf(fighter, later), 'Idiomas')).toEqual(['Idiomas', 'Común']);
    expect(only(factsOf([{ type: 'select-class', classId: 'rogue' }]), 'Idiomas')).toEqual([
      'Idiomas',
      'Común y Jerga de ladrones',
    ]);
  });
});

describe('what a change took away, in words', () => {
  test('a list of fields', () => {
    expect(clearedMessage({ cause: 'class', fields: ['habilidades', 'conjuros'] })).toBe(
      'Al cambiar de clase se han quitado: habilidades y conjuros.',
    );
  });

  test('one field, and each cause', () => {
    expect(clearedMessage({ cause: 'background', fields: ['compras'] })).toBe(
      'Al cambiar de trasfondo se han quitado: compras.',
    );
    expect(clearedMessage({ cause: 'species', fields: ['dote de la especie'] })).toBe(
      'Al cambiar de especie se han quitado: dote de la especie.',
    );
  });
});

describe('items that share a name', () => {
  const item = (id: string, categories: string[]): Item => ({
    ...(profile.items[0] as Item),
    id,
    name: 'Bastón',
    categories,
  });
  const categories = [
    { id: 'a', name: 'Arma' },
    { id: 'b', name: 'Foco Arcano' },
    { id: 'c', name: 'Herramienta' },
  ];

  test('are told apart by a category only they have, and by none when they share all', () => {
    const named = disambiguate(
      [
        item('p', ['a', 'b']),
        item('q', ['a']),
        item('r', ['c']),
        { ...item('s', ['a']), name: 'Cuerda' },
      ],
      categories,
    );
    expect([...named]).toEqual([
      ['p', 'Bastón (foco arcano)'],
      ['q', 'Bastón'],
      ['r', 'Bastón (herramienta)'],
      ['s', 'Cuerda'],
    ]);
  });

  test('a category the profile does not list leaves the plain name', () => {
    const named = disambiguate([item('p', ['zz']), item('q', ['a'])], categories);
    expect(named.get('p')).toBe('Bastón');
    expect(named.get('q')).toBe('Bastón (arma)');
  });
});

describe('the lines of equipment', () => {
  const monk = [
    { type: 'select-class', classId: 'monk' },
    { type: 'select-background', backgroundId: 'soldier' },
    { type: 'set-package', which: 'class', id: 'a' },
    { type: 'set-package', which: 'background', id: 'a' },
  ] as const;
  const labels = (extra: object, packages?: readonly EquipmentPackage[]) => {
    const { draft } = play(monk);
    const chosen =
      packages ??
      packagesOf(chosenPackages(draft, classOf(profile, 'monk'), backgroundOf(profile, 'soldier')));
    return equipmentLabels({ ...draft, ...extra }, chosen, profile);
  };

  test('the tool the package leaves to pick, and what was bought, come after what is given', () => {
    expect(labels({ toolIds: ['dice'], purchases: [{ itemId: 'rope', quantity: 2 }] })).toEqual([
      'Lanza ×2',
      'Daga ×5',
      'Paquete de explorador',
      'Arco corto',
      'Flechas ×20',
      'Útiles de sanador',
      'Aljaba',
      'Ropas de viaje',
      'Dados',
      'Cuerda ×2',
    ]);
  });

  test('a note stays with its item, and the same item with another note is another line', () => {
    const stack = (note: string | undefined) => ({ itemId: 'spear', quantity: 1, note });
    const noted = {
      id: 'n',
      items: [stack('(de plata)'), stack('(de plata)'), stack(undefined)],
      money: null,
    } as unknown as EquipmentPackage;
    expect(labels({ toolIds: [] }, [noted])).toEqual(['Lanza (de plata) ×2', 'Lanza']);
  });
});

describe('the cantrips a character has from the other sources', () => {
  const tiefling = [
    ...wizardActions,
    { type: 'select-species', speciesId: 'tiefling' },
    {
      type: 'set-species-choice',
      choiceId: 'fiendish-legacy',
      optionId: 'fiendish-legacy-abyssal',
    },
    { type: 'set-feat-field', source: 'background', field: 'abilityId', value: 'int' },
  ] as const;
  const held = (asking: 'class' | 'background' | 'species') => {
    const { draft } = play(tiefling);
    return cantripsFromOthers(draft, profile, asking);
  };

  test('the spells of the species that are cantrips come first, then every source but the one asking', () => {
    expect(held('class')).toEqual([
      'thaumaturgy',
      'poison-spray',
      'ray-of-frost',
      'shocking-grasp',
    ]);
    expect(held('background')).toEqual([
      'thaumaturgy',
      'poison-spray',
      'fire-bolt',
      'light',
      'mage-hand',
    ]);
    expect(held('species')).toEqual([
      'thaumaturgy',
      'poison-spray',
      'fire-bolt',
      'light',
      'mage-hand',
      'ray-of-frost',
      'shocking-grasp',
    ]);
  });

  test('a lineage not chosen, a species without lineage and no species give none', () => {
    const noLineage = play([{ type: 'select-species', speciesId: 'elf' }]).draft;
    expect(cantripsFromOthers(noLineage, profile, 'class')).toEqual([]);
    const dwarf = play([{ type: 'select-species', speciesId: 'dwarf' }]).draft;
    expect(cantripsFromOthers(dwarf, profile, 'class')).toEqual([]);
    expect(cantripsFromOthers(play([]).draft, profile, 'class')).toEqual([]);
  });

  test('the spells of a lineage that are not cantrips are not held', () => {
    const elf = play([
      { type: 'select-species', speciesId: 'elf' },
      { type: 'set-species-choice', choiceId: 'elven-lineage', optionId: 'elven-lineage-high-elf' },
    ]).draft;
    expect(cantripsFromOthers(elf, profile, 'class')).toEqual(['prestidigitation']);
  });
});

describe('the facts the picks of a rogue and of a feat add', () => {
  test('the skills held with expertise are marked, and the others are not', () => {
    const facts = factsOf([
      { type: 'select-class', classId: 'rogue' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'criminal' },
      { type: 'toggle', field: 'expertiseSkillIds', id: 'stealth' },
    ]);
    expect(facts.find(([label]) => label === 'Habilidades')?.[1]).toBe(
      'Juego de manos y Sigilo (pericia)',
    );
  });

  test('a feat with as many cantrips as spells still tells its spells', () => {
    const { draft } = play(wizardStart);
    const picked = {
      ...draft,
      backgroundFeat: { ...draft.backgroundFeat, cantripIds: ['light'], spellIds: ['shield'] },
    };
    const facts = summaryFacts(picked, profile, previewDraft(picked, profile));
    expect(facts.find(([label]) => label === 'Conjuros')?.[1]).toBe(
      'Iniciado en la magia: Luz y Escudo',
    );
  });
});
