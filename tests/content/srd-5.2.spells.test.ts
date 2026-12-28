import { describe, expect, it } from 'vitest';
import { realFixes } from './srd-5.2/mapping/realFixes';
import { byId, glossary, profile, withTheSrdLayer } from './srdLayerHarness';

withTheSrdLayer();

describe('the spell fix data', () => {
  it('names only subclasses, lineages and species of the profile', () => {
    const subclassIds = profile.classes.flatMap((c) => c.subclasses.map((sub) => sub.id));
    const lineageIds = profile.species.flatMap((species) =>
      species.choices.flatMap((choice) => (choice.kind === 'lineage' ? choice.options : [])),
    );
    expect(Object.keys(realFixes.subclassSpells).every((id) => subclassIds.includes(id))).toBe(
      true,
    );
    expect(Object.keys(realFixes.lineageSpells).sort()).toEqual(
      lineageIds
        .filter((option) => option.spells.length > 0)
        .map((option) => option.id)
        .sort(),
    );
    expect(Object.keys(realFixes.speciesSpells)).toEqual(['tiefling']);
  });
});

describe('spells', () => {
  const spellOf = (id: string) => byId(profile.spells, id);
  const ofLevel = (level: number) => profile.spells.filter((spell) => spell.level === level);
  const spellsOf = (classId: string, level: number) =>
    ofLevel(level).filter((spell) => spell.classes.includes(classId));

  it('has all the 339 spells of the SRD, with the count of each level', () => {
    const levels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(levels.map((level) => ofLevel(level).length)).toEqual([
      27, 57, 57, 42, 34, 38, 31, 20, 17, 16,
    ]);
    expect(profile.spells).toHaveLength(339);
    expect(new Set(profile.spells.map((spell) => spell.id)).size).toBe(339);
  });

  it('keeps the official Spanish names of the high-level spells', () => {
    expect(spellOf('wall-of-fire').name).toBe('Muro de fuego');
    expect(spellOf('wish').name).toBe('Deseo');
    expect(spellOf('true-resurrection').name).toBe('Resurrección verdadera');
    expect(spellOf('dimension-door').name).toBe('Puerta dimensional');
    expect(spellOf('meteor-swarm').name).toBe('Tormenta de meteoritos');
    expect(spellOf('power-word-kill').name).toBe('Palabra de poder: matar');
    expect(spellOf('time-stop').name).toBe('Parar el tiempo');
    expect(spellOf('geas').name).toBe('Geas');
  });

  it('keeps the casting data of the spells above level 3', () => {
    expect(spellOf('wish')).toMatchObject({
      level: 9,
      school: 'conjuration',
      classes: ['sorcerer', 'wizard'],
      castingTime: 'Acción',
      range: 'Lanzador',
      duration: 'Instantáneo',
    });
    expect(spellOf('wall-of-fire')).toMatchObject({
      level: 4,
      range: '36 m',
      duration: 'Concentración, hasta 1 minuto',
      concentration: true,
    });
    expect(spellOf('true-resurrection')).toMatchObject({
      level: 9,
      castingTime: '1 hora',
      range: 'Toque',
      duration: 'Instantáneo',
    });
    expect(spellOf('teleport').range).toBe('3 m');
    expect(spellOf('dimension-door').range).toBe('150 m');
    expect(spellOf('contact-other-plane').ritual).toBe(true);
    expect(spellOf('contact-other-plane').castingTime).toBe('1 minuto');
    expect(spellOf('dream').range).toBe('Especial');
    expect(spellOf('mirage-arcane').range).toBe('Vista');
    expect(spellOf('word-of-recall').range).toBe('1,5 m');
    expect(spellOf('plane-shift').range).toBe('Toque');
    expect(spellOf('astral-projection').range).toBe('3 m');
    expect(spellOf('meteor-swarm').range).toBe('1,5 km');
    expect(spellOf('project-image').range).toBe('750 km');
  });

  it('has a Spanish text for each spell of the profile and for no other', () => {
    expect(Object.keys(glossary.spells).sort()).toEqual(profile.spells.map((s) => s.id).sort());
  });

  it('names the schools in Spanish', () => {
    expect(profile.spellSchools).toEqual([
      { id: 'abjuration', name: 'Abjuración' },
      { id: 'conjuration', name: 'Conjuración' },
      { id: 'divination', name: 'Adivinación' },
      { id: 'enchantment', name: 'Encantamiento' },
      { id: 'evocation', name: 'Evocación' },
      { id: 'illusion', name: 'Ilusionismo' },
      { id: 'necromancy', name: 'Nigromancia' },
      { id: 'transmutation', name: 'Transmutación' },
    ]);
  });

  it('keeps the official Spanish names', () => {
    expect(spellOf('magic-missile').name).toBe('Proyectil mágico');
    expect(spellOf('fireball').name).toBe('Bola de fuego');
    expect(spellOf('cure-wounds').name).toBe('Curar heridas');
    expect(spellOf('mage-hand').name).toBe('Mano de mago');
    expect(spellOf('ray-of-frost').name).toBe('Rayo de escarcha');
    expect(spellOf('speak-with-animals').name).toBe('Hablar con los animales');
    expect(spellOf('dispel-magic').name).toBe('Disipar magia');
  });

  it('describes a spell in full', () => {
    expect(spellOf('fireball')).toEqual({
      id: 'fireball',
      name: 'Bola de fuego',
      level: 3,
      school: 'evocation',
      classes: ['sorcerer', 'wizard'],
      castingTime: 'Acción',
      range: '45 m',
      components: {
        verbal: true,
        somatic: true,
        material: 'una pelota de guano de murciélago y azufre',
      },
      duration: 'Instantáneo',
      concentration: false,
      ritual: false,
      description: expect.stringContaining('esfera de 6 m de radio'),
      higherLevel: 'El daño aumenta en 1d6 por cada nivel por encima de 3 que tenga el espacio.',
      effect: {
        kind: 'save',
        rangeFeet: 150,
        abilityId: 'dex',
        dice: { count: 8, die: 6, more: 1 },
        damageTypeId: 'fire',
        halfOnSuccess: true,
        area: { shape: 'sphere', feet: 20 },
      },
    });
  });

  it('gives each cantrip its upgrade and each other spell its slot text where the SRD does', () => {
    expect(spellOf('fire-bolt').higherLevel).toContain('5 (2d10)');
    expect(spellOf('mage-hand').higherLevel).toBeNull();
    expect(spellOf('magic-missile').higherLevel).toBe(
      'El conjuro crea un dardo adicional por cada nivel por encima de 1 que tenga el espacio.',
    );
    expect(ofLevel(0).filter((spell) => spell.higherLevel !== null)).toHaveLength(15);
    expect(profile.spells.filter((spell) => spell.higherLevel !== null)).toHaveLength(
      Object.values(glossary.spells).filter((text) => 'higherLevel' in text).length,
    );
  });

  it('writes every description and every text in Spanish, none empty', () => {
    for (const spell of profile.spells) {
      expect(spell.description.length, spell.id).toBeGreaterThan(40);
      expect(spell.name.length, spell.id).toBeGreaterThan(0);
      expect(spell.description, spell.id).not.toMatch(/\b(the|you|your|and|feet|foot)\b/i);
      expect(spell.description, spell.id).not.toMatch(/[\u00ad\t\u00a0]/);
    }
  });

  it('converts the ranges to metres, as the Spanish SRD writes them', () => {
    expect([...new Set(profile.spells.map((spell) => spell.range))].sort()).toEqual([
      '1,5 km',
      '1,5 m',
      '150 m',
      '18 m',
      '27 m',
      '3 m',
      '30 m',
      '36 m',
      '4,5 m',
      '45 m',
      '750 km',
      '9 m',
      '90 m',
      'Especial',
      'Ilimitado',
      'Lanzador',
      'Toque',
      'Vista',
    ]);
    expect(spellOf('magic-missile').range).toBe('36 m');
    expect(spellOf('mage-hand').range).toBe('9 m');
    expect(spellOf('cure-wounds').range).toBe('Toque');
    expect(spellOf('shield').range).toBe('Lanzador');
    expect(spellOf('fog-cloud').range).toBe('36 m');
    expect(spellOf('sending').range).toBe('Ilimitado');
    expect(spellOf('clairvoyance').range).toBe('1,5 km');
    expect(spellOf('thunderwave').range).toBe('Lanzador');
    expect(spellOf('thaumaturgy').range).toBe('9 m');
  });

  it('translates the durations and casting times', () => {
    expect([...new Set(profile.spells.map((spell) => spell.duration))].sort()).toEqual([
      '1 asalto',
      '1 día',
      '1 hora',
      '1 minuto',
      '10 días',
      '10 minutos',
      '24 horas',
      '30 días',
      '7 días',
      '8 horas',
      'Concentración, hasta 1 día',
      'Concentración, hasta 1 hora',
      'Concentración, hasta 1 minuto',
      'Concentración, hasta 10 minutos',
      'Concentración, hasta 2 horas',
      'Concentración, hasta 6 asaltos',
      'Concentración, hasta 8 horas',
      'Especial',
      'Hasta 1 hora',
      'Hasta 1 minuto',
      'Hasta 8 horas',
      'Hasta que sea disipado',
      'Hasta que sea disipado o se active',
      'Instantáneo',
    ]);
    expect([...new Set(profile.spells.map((spell) => spell.castingTime))].sort()).toEqual([
      '1 hora',
      '1 minuto',
      '10 minutos',
      '12 horas',
      '24 horas',
      '8 horas',
      'Acción',
      'Acción (sobrecrecimiento) u 8 horas (fertilización)',
      'Acción adicional',
      'Acción adicional, que realizas de inmediato tras acertar a un objetivo con un arma cuerpo a cuerpo o un ataque sin armas',
      'Acción adicional, que realizas de inmediato tras acertar a una criatura con un arma',
      'Acción adicional, que realizas de inmediato tras acertar a una criatura con un arma cuerpo a cuerpo o un ataque sin armas',
      'Reacción, que llevas a cabo cuando te acierta una tirada de ataque o eres el objetivo del conjuro proyectil mágico',
      'Reacción, que llevas a cabo cuando tú o una criatura que puedas ver a 18 m o menos de ti caigáis',
      'Reacción, que llevas a cabo cuando una criatura que puedas ver a 18 m o menos de ti lance un conjuro usando componentes verbales, somáticos o materiales',
      'Reacción, que llevas a cabo en respuesta a recibir daño de una criatura que puedas ver a 18 m o menos de ti',
    ]);
    expect(spellOf('bless').duration).toBe('Concentración, hasta 1 minuto');
    expect(spellOf('hex').castingTime).toBe('Acción adicional');
  });

  it('flags concentration and rituals', () => {
    expect(profile.spells.filter((spell) => spell.concentration)).toHaveLength(133);
    expect(profile.spells.filter((spell) => spell.ritual)).toHaveLength(29);
    for (const spell of profile.spells.filter((s) => s.concentration)) {
      expect(spell.duration, spell.id).toMatch(/^Concentración, hasta /);
    }
    for (const id of ['bless', 'haste', 'hold-person', 'fly', 'hex']) {
      expect(spellOf(id).concentration, id).toBe(true);
    }
    for (const id of ['detect-magic', 'alarm', 'augury', 'identify']) {
      expect(spellOf(id).ritual, id).toBe(true);
    }
    for (const id of ['fireball', 'magic-missile', 'cure-wounds', 'shield']) {
      expect(spellOf(id).concentration, id).toBe(false);
      expect(spellOf(id).ritual, id).toBe(false);
    }
    expect(spellOf('detect-magic').concentration).toBe(true);
    expect(spellOf('detect-magic').duration).toBe('Concentración, hasta 10 minutos');
    expect(spellOf('detect-magic').castingTime).toBe('Acción');
  });

  it('has a material text exactly where the spell has a material component', () => {
    const texts: Record<string, object> = glossary.spells;
    const withMaterial = profile.spells.filter((spell) => spell.components.material !== null);
    expect(withMaterial).toHaveLength(189);
    for (const spell of withMaterial) {
      expect(Object.hasOwn(texts[spell.id] ?? {}, 'material'), spell.id).toBe(true);
    }
    // The Spanish SRD says V, S, M; we follow the English original (likely a translation erratum).
    expect(spellOf('hypnotic-pattern').components).toEqual({
      verbal: false,
      somatic: true,
      material: 'una pizca de confeti',
    });
    expect(spellOf('mage-hand').components).toEqual({
      verbal: true,
      somatic: true,
      material: null,
    });
  });

  it('keeps the stat block of Find Steed and the table of Augury readable', () => {
    expect(spellOf('find-steed').description).toContain('Fue 18 (mod. +4, salv. +4)');
    expect(spellOf('find-steed').higherLevel).toBe(
      'Usa el nivel del espacio de conjuro para determinar el nivel del conjuro en el perfil.',
    );
    expect(spellOf('augury').description).toContain('Fortuna y desdicha: Buenos y malos');
  });

  it('has as many spells per class and level as the Spanish SRD class lists', () => {
    const counts = (classId: string) =>
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => spellsOf(classId, l).length);
    // The SRD class tables leave out Phantasmal Force (bard, sorcerer, wizard) and Mind Spike
    // (sorcerer), whose own descriptions list those classes; the counts here include them.
    expect(counts('bard')).toEqual([10, 23, 23, 17, 10, 17, 8, 11, 6, 5]);
    expect(counts('cleric')).toEqual([7, 15, 17, 19, 9, 13, 11, 8, 5, 5]);
    expect(counts('druid')).toEqual([11, 18, 21, 13, 18, 15, 10, 6, 8, 4]);
    expect(counts('paladin')).toEqual([0, 13, 11, 6, 4, 4, 0, 0, 0, 0]);
    expect(counts('ranger')).toEqual([0, 13, 15, 12, 5, 3, 0, 0, 0, 0]);
    expect(counts('sorcerer')).toEqual([16, 21, 27, 21, 13, 12, 11, 8, 6, 5]);
    expect(counts('warlock')).toEqual([7, 12, 10, 11, 5, 7, 4, 4, 5, 7]);
    expect(counts('wizard')).toEqual([15, 30, 36, 29, 26, 24, 19, 15, 12, 12]);
    expect(spellOf('phantasmal-force').classes).toEqual(['bard', 'sorcerer', 'wizard']);
    expect(spellOf('mind-spike').classes).toContain('sorcerer');
  });

  it('lists the wizard cantrips as the Spanish SRD does', () => {
    const names = spellsOf('wizard', 0).map((spell) => spell.name);
    expect(names.sort((a, b) => a.localeCompare(b, 'es'))).toEqual([
      'Agarre electrizante',
      'Descarga de fuego',
      'Elementalismo',
      'Ilusión menor',
      'Impacto certero',
      'Luces danzantes',
      'Luz',
      'Mano de mago',
      'Mensaje',
      'Prestidigitación',
      'Rayo de escarcha',
      'Reparar',
      'Rociada venenosa',
      'Salpicadura ácida',
      'Toque helado',
    ]);
  });

  it('keeps the tables and stat blocks of the high-level spells readable', () => {
    expect(spellOf('confusion').description).toContain(
      '1: El objetivo no usa ninguna acción y emplea todo su movimiento',
    );
    expect(spellOf('confusion').description).toContain(
      '9–10: El objetivo elige su comportamiento.',
    );
    expect(spellOf('control-weather').description).toContain(
      'Temperatura (nivel: estado)\n1: Ola de calor',
    );
    expect(spellOf('creation').description).toContain('Gemas: 10 minutos');
    expect(spellOf('reincarnate').description).toContain('2: Dracónido');
    expect(spellOf('reincarnate').description).toContain('3: Elfo');
    expect(spellOf('reincarnate').description).toContain('8: Mediano');
    expect(spellOf('reincarnate').description).toContain('10: Tiefling');
    expect(spellOf('prismatic-wall').description).toContain(
      'Capas prismáticas (orden: efectos)\n1: Roja.',
    );
    expect(spellOf('prismatic-wall').description).toContain('\n7: Violeta.');
    expect(spellOf('prismatic-spray').description).toContain('8: Especial. Dos rayos');
    expect(spellOf('prismatic-spray').description).toContain(
      '7: Violeta. Si falla la tirada: El objetivo',
    );
    expect(spellOf('teleport').description).toContain(
      'Resultado del teletransporte (familiaridad: resultado)\nCírculo permanente: en el objetivo 01–00',
    );
    expect(spellOf('teleport').description).toContain(
      'Muy familiar: percance 01–05; área similar 06–13; lejos del objetivo 14–24; en el objetivo 25–00',
    );
    expect(spellOf('divine-word').description).toContain(
      '41–50: El objetivo tiene el estado de ensordecido',
    );
    expect(spellOf('scrying').description).toContain(
      'Parte del cuerpo, mechón de pelo o trozo de uña: −10',
    );
    for (const id of ['giant-insect', 'summon-dragon', 'animate-objects']) {
      expect(spellOf(id).description, id).toContain('Fue ');
      expect(spellOf(id).description, id).toMatch(/\nCar \d+ \(mod\. [+−]\d, salv\. [+−]\d\)\n/);
      expect(spellOf(id).description, id).not.toContain('MOD. SALV.');
    }
    expect(spellOf('summon-dragon').higherLevel).toBe(
      'Usa el nivel del espacio de conjuro para determinar el nivel del conjuro en el perfil.',
    );
    expect(spellOf('summon-dragon').description).toContain(
      'Idiomas: dracónico, entiende los idiomas que conozcas\nVD:',
    );
  });

  it('puts each description under its own spell, with no text of another page', () => {
    expect(spellOf('banishment').description).toMatch(
      /^Una criatura que puedas ver dentro del alcance deberá superar una tirada de salvación de Carisma o se teletransportará a un semiplano inofensivo/,
    );
    expect(spellOf('banishment').description).toMatch(/de criatura\.$/);
    expect(spellOf('banishment').higherLevel).toBe(
      'Puedes hacer objetivo a una criatura adicional por cada nivel por encima de 4 que tenga el espacio.',
    );
    for (const spell of profile.spells) {
      for (const text of [spell.description, spell.higherLevel ?? 'Texto.']) {
        expect(text, spell.id).toMatch(/^[A-ZÁÉÍÓÚÑ¿¡“«0-9•]/);
        expect(text.split('\n').at(-1), spell.id).toMatch(/[.:)”\]!?]$|: [^.]+$/);
      }
    }
  });

  it('puts each description under its own spell, with no text of the next page', () => {
    expect(spellOf('detect-thoughts').description).toMatch(
      /^Activas uno de los siguientes efectos/,
    );
    expect(spellOf('detect-thoughts').description).toContain('Leer pensamientos.');
    expect(spellOf('find-traps').description).toMatch(/trampa que detectas\.$/);
    expect(spellOf('find-traps').higherLevel).toBeNull();
  });

  it('gives every Magic Initiate list of the backgrounds cantrips and first-level spells', () => {
    const lists = profile.backgrounds
      .filter((background) => background.originFeat === 'magic-initiate')
      .map((background) => background.originFeatOption);
    expect(lists.sort()).toEqual(['cleric', 'wizard']);
    for (const classId of ['cleric', 'druid', 'wizard']) {
      expect(spellsOf(classId, 0).length, classId).toBeGreaterThanOrEqual(2);
      expect(spellsOf(classId, 1).length, classId).toBeGreaterThanOrEqual(1);
    }
  });

  it('gives the lineages and the tiefling their spells', () => {
    const lineage = (speciesId: string, optionId: string) => {
      const choice = byId(profile.species, speciesId).choices.find((c) => c.kind === 'lineage');
      return choice?.kind === 'lineage' ? byId(choice.options, optionId).spells : [];
    };
    expect(lineage('elf', 'elven-lineage-drow')).toEqual([
      { level: 1, spellId: 'dancing-lights' },
      { level: 3, spellId: 'faerie-fire' },
      { level: 5, spellId: 'darkness' },
    ]);
    expect(lineage('elf', 'elven-lineage-high-elf').map((s) => s.spellId)).toEqual([
      'prestidigitation',
      'detect-magic',
      'misty-step',
    ]);
    expect(lineage('elf', 'elven-lineage-wood-elf').map((s) => s.spellId)).toEqual([
      'druidcraft',
      'longstrider',
      'pass-without-trace',
    ]);
    expect(lineage('gnome', 'gnomish-lineage-forest-gnome').map((s) => s.spellId)).toEqual([
      'minor-illusion',
      'speak-with-animals',
    ]);
    expect(lineage('gnome', 'gnomish-lineage-rock-gnome').map((s) => s.spellId)).toEqual([
      'mending',
      'prestidigitation',
    ]);
    expect(lineage('tiefling', 'fiendish-legacy-abyssal').map((s) => s.spellId)).toEqual([
      'poison-spray',
      'ray-of-sickness',
      'hold-person',
    ]);
    expect(lineage('tiefling', 'fiendish-legacy-chthonic').map((s) => s.spellId)).toEqual([
      'chill-touch',
      'false-life',
      'ray-of-enfeeblement',
    ]);
    expect(lineage('tiefling', 'fiendish-legacy-infernal').map((s) => s.spellId)).toEqual([
      'fire-bolt',
      'hellish-rebuke',
      'darkness',
    ]);
    expect(lineage('dragonborn', 'draconic-ancestor-red')).toEqual([]);
    expect(byId(profile.species, 'tiefling').spells).toEqual([
      { level: 1, spellId: 'thaumaturgy' },
    ]);
    const withSpells = profile.species.filter((species) => species.spells.length > 0);
    expect(withSpells.map((species) => species.id)).toEqual(['tiefling']);
  });
});
