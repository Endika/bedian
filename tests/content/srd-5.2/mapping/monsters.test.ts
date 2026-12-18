import { describe, expect, it } from 'vitest';
import type { ClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';
import {
  MissingTranslationError,
  type MonsterText,
} from '../../../../src/content/srd-5.2/mapping/glossary';
import {
  assertMonsterTextsUsed,
  languageIdsIn,
  MONSTER_FILE_LIMITS,
  MonsterDataError,
  mapMonster,
  mapMonsterIndex,
  mapMonsters,
  monsterFileName,
  monsterSources,
  splitMonsters,
} from '../../../../src/content/srd-5.2/mapping/monsters';
import type { RawMonster } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary } from './glossaryFixture';
import { noFixes } from './realFixes';

const goblinText = makeGlossary().monsters.goblin as MonsterText;

const glossaryWith = (text: Partial<MonsterText>, id = 'goblin') => {
  const glossary = makeGlossary();
  return { ...glossary, monsters: { ...glossary.monsters, [id]: { ...goblinText, ...text } } };
};

const goblin: RawMonster = {
  index: 'goblin',
  size: 'Small',
  type: 'humanoid',
  armor_class: [{ value: 15 }],
  hit_points: 10,
  hit_points_roll: '3d6',
  speed: { walk: '30 ft.' },
  strength: 8,
  dexterity: 15,
  constitution: 10,
  intelligence: 10,
  wisdom: 8,
  charisma: 8,
  proficiencies: [{ value: 6, proficiency: { index: 'skill-stealth' } }],
  damage_vulnerabilities: [],
  damage_resistances: [],
  damage_immunities: [],
  condition_immunities: [],
  senses: { darkvision: '60 ft.', passive_perception: 9 },
  languages: 'Common, Goblin',
  challenge_rating: 0.25,
  proficiency_bonus: 2,
  xp: 50,
};

const fixes: ClassFixes = { ...noFixes, monsterInitiatives: { goblin: [2, 12] } };
const languageIds = ['common', 'goblin', 'deep-speech'];

const map = (raw: Partial<RawMonster> = {}, text: Partial<MonsterText> = {}, extra = fixes) =>
  mapMonster({ ...goblin, ...raw }, languageIds, glossaryWith(text), extra);

describe('mapMonster', () => {
  it('maps a goblin from the data and the Spanish text', () => {
    expect(map()).toEqual({
      id: 'goblin',
      name: 'Goblin',
      sizes: ['small'],
      type: 'humanoid',
      swarmSize: null,
      tags: [],
      alignment: 'neutral malvado',
      armorClass: 15,
      initiative: { modifier: 2, score: 12 },
      hitPoints: { average: 10, formula: '3d6' },
      speeds: [{ modeId: 'walk', metres: 9, hover: false, note: null }],
      abilities: [
        { abilityId: 'str', score: 8, modifier: -1, save: -1 },
        { abilityId: 'dex', score: 15, modifier: 2, save: 2 },
        { abilityId: 'con', score: 10, modifier: 0, save: 0 },
        { abilityId: 'int', score: 10, modifier: 0, save: 0 },
        { abilityId: 'wis', score: 8, modifier: -1, save: -1 },
        { abilityId: 'cha', score: 8, modifier: -1, save: -1 },
      ],
      skills: [{ skillId: 'stealth', bonus: 6 }],
      damageVulnerabilities: [],
      damageResistances: [],
      damageImmunities: [],
      conditionImmunities: [],
      gear: [],
      senses: [{ senseId: 'darkvision', metres: 18 }],
      sensesNote: null,
      passivePerception: 9,
      languages: { languageIds: ['common', 'goblin'], description: 'común, goblin' },
      challenge: { rating: 0.25, xp: 50, xpInLair: null },
      proficiencyBonus: 2,
      traits: [{ name: 'Fuga ágil', description: 'Se desengancha.', attack: null, save: null }],
      actions: [
        { name: 'Cimitarra', description: 'Un tajo.\nOtro tajo.', attack: null, save: null },
      ],
      attacksPerAction: 1,
      bonusActions: [],
      reactions: [],
      legendaryActions: null,
    });
  });

  it('refuses a monster without Spanish text', () => {
    expect(() =>
      mapMonster({ ...goblin, index: 'orc' }, languageIds, makeGlossary(), fixes),
    ).toThrow(MissingTranslationError);
  });

  it('keeps the tags, the gear and the remark on the senses of the Spanish text', () => {
    const monster = map(
      { gear: 'Dagger', senses: { darkvision: '60 ft. (unimpeded)', passive_perception: 9 } },
      { tags: ['duende'], gear: ['daga', 'arco'], sensesNote: 'sin trabas' },
    );
    expect(monster.tags).toEqual(['duende']);
    expect(monster.gear).toEqual(['daga', 'arco']);
    expect(monster.sensesNote).toBe('sin trabas');
    expect(monster.senses).toEqual([{ senseId: 'darkvision', metres: 18 }]);
  });

  it('copies the tags and the gear instead of sharing them', () => {
    const tags = ['duende'];
    const gear = ['daga'];
    const monster = map({ gear: 'Dagger' }, { tags, gear });
    expect(monster.tags).not.toBe(tags);
    expect(monster.gear).not.toBe(gear);
  });

  it('refuses gear in only one of the data and the Spanish text', () => {
    expect(() => map({ gear: 'Dagger' })).toThrow(
      'Monster "goblin" has gear in only one of the data and the Spanish text',
    );
    expect(() => map({}, { gear: ['daga'] })).toThrow(
      'Monster "goblin" has gear in only one of the data and the Spanish text',
    );
  });

  it('accepts a remark on one sense when the others have none', () => {
    const monster = map(
      { senses: { darkvision: '60 ft. (x)', blindsight: '10 ft.', passive_perception: 9 } },
      { sensesNote: 'x' },
    );
    expect(monster.senses).toEqual([
      { senseId: 'blindsight', metres: 3 },
      { senseId: 'darkvision', metres: 18 },
    ]);
  });

  it('refuses a remark on the senses in only one of the data and the Spanish text', () => {
    const message =
      'Monster "goblin" has a remark on the senses in only one of the data and the Spanish text';
    expect(() => map({ senses: { darkvision: '60 ft. (x)', passive_perception: 9 } })).toThrow(
      message,
    );
    expect(() => map({}, { sensesNote: 'x' })).toThrow(message);
  });

  it('keeps the challenge in the lair', () => {
    expect(map({ challenge_rating: 10, xp: 5900, xp_in_lair: 7200 }).challenge).toEqual({
      rating: 10,
      xp: 5900,
      xpInLair: 7200,
    });
  });

  it('maps the legendary actions with their text', () => {
    const legendary = {
      description: 'Usos: 3.',
      actions: [{ name: 'Latigazo', description: 'Un ataque.' }],
    };
    expect(map({}, { legendary }).legendaryActions).toEqual({
      description: 'Usos: 3.',
      actions: [{ name: 'Latigazo', description: 'Un ataque.', attack: null, save: null }],
    });
  });

  it('reads the attacks and the saving throws of every kind of entry', () => {
    const attack =
      'Tirada de ataque cuerpo a cuerpo: +4, alcance 1,5 m. Acierto: 5 (1d6 + 2) de daño perforante.';
    const save =
      'Tirada de salvación de Destreza: CD 13, una criatura. Fallo: 7 (2d6) de daño de fuego. Éxito: la mitad del daño.';
    const monster = map(
      {},
      {
        traits: [{ name: 'Rasgo', description: save }],
        actions: [
          { name: 'Ataque múltiple', description: 'El goblin realiza dos ataques.' },
          { name: 'Corte', description: attack },
        ],
        bonusActions: [{ name: 'Aliento', description: save }],
        reactions: [{ name: 'Réplica', description: attack }],
        legendary: { description: 'Usos: 3.', actions: [{ name: 'Golpe', description: attack }] },
      },
    );
    const readAttack = {
      range: 'melee',
      bonus: 4,
      reachMetres: 1.5,
      normalMetres: null,
      longMetres: null,
      damage: [{ dice: '1d6+2', damageTypeId: 'piercing' }],
    };
    const readSave = {
      abilityId: 'dex',
      dc: 13,
      damage: [{ dice: '2d6', damageTypeId: 'fire' }],
      halfOnSuccess: true,
    };
    expect(monster.traits.map((entry) => [entry.attack, entry.save])).toEqual([[null, readSave]]);
    expect(monster.actions.map((entry) => [entry.attack, entry.save])).toEqual([
      [null, null],
      [readAttack, null],
    ]);
    expect(monster.bonusActions.map((entry) => [entry.attack, entry.save])).toEqual([
      [null, readSave],
    ]);
    expect(monster.reactions.map((entry) => [entry.attack, entry.save])).toEqual([
      [readAttack, null],
    ]);
    expect(monster.legendaryActions?.actions.map((entry) => [entry.attack, entry.save])).toEqual([
      [readAttack, null],
    ]);
    expect(monster.attacksPerAction).toBe(2);
  });

  it('counts the attacks of the Multiattack action, wherever it is among the actions', () => {
    const monster = map(
      {},
      {
        actions: [
          { name: 'Corte', description: 'Un tajo que realiza tres ataques.' },
          {
            name: 'Ataque múltiple',
            description: 'El goblin realiza dos ataques con su cimitarra.',
          },
        ],
      },
    );
    expect(monster.attacksPerAction).toBe(2);
  });

  it('maps the bonus actions and the reactions', () => {
    const monster = map(
      {},
      {
        bonusActions: [{ name: 'Huida', description: 'Se va.' }],
        reactions: [{ name: 'Parada', description: 'Se cubre.' }],
      },
    );
    expect(monster.bonusActions).toEqual([
      { name: 'Huida', description: 'Se va.', attack: null, save: null },
    ]);
    expect(monster.reactions).toEqual([
      { name: 'Parada', description: 'Se cubre.', attack: null, save: null },
    ]);
  });

  it('refuses a monster without an initiative', () => {
    expect(() => map({}, {}, noFixes)).toThrow(
      'Monster "goblin" has no initiative in the fix data',
    );
  });
});

describe('sizes and types', () => {
  it('keeps both sizes of a monster that is one or the other', () => {
    expect(map({ size: 'Medium or small' }).sizes).toEqual(['medium', 'small']);
  });

  it.each([['Tiny'], ['Huge'], ['Gargantuan']])('lowercases the size %s', (size) => {
    expect(map({ size }).sizes).toEqual([size.toLowerCase()]);
  });

  it('refuses a size that is not one of the six', () => {
    expect(() => map({ size: 'Colossal' })).toThrow(
      'Monster "goblin" has an unsupported size "Colossal"',
    );
    expect(() => map({ size: 'Medium or colossal' })).toThrow(MonsterDataError);
  });

  it('turns a swarm into its creature type and the size of its members', () => {
    expect(map({ type: 'swarm of tiny beasts' })).toMatchObject({
      type: 'beast',
      swarmSize: 'tiny',
    });
    expect(map({ type: 'swarm of tiny undead' })).toMatchObject({
      type: 'undead',
      swarmSize: 'tiny',
    });
  });

  it('refuses an unknown creature type', () => {
    expect(() => map({ type: 'blob' })).toThrow('Monster "goblin" has an unsupported type "blob"');
  });
});

describe('speeds', () => {
  it('lists the speeds in metres, walking first and the rest as the Spanish names sort', () => {
    const speeds = map({
      speed: {
        fly: '60 ft.',
        climb: '25 ft.',
        swim: '40 ft.',
        burrow: '5 ft.',
        walk: '30 ft.',
      },
    }).speeds;
    expect(speeds.map(({ modeId, metres }) => [modeId, metres])).toEqual([
      ['walk', 9],
      ['burrow', 1.5],
      ['swim', 12],
      ['climb', 7.5],
      ['fly', 18],
    ]);
  });

  it('lets only a flying speed hover', () => {
    const hovering = map({ speed: { walk: '30 ft.', fly: '30 ft.', hover: true } }).speeds;
    expect(hovering.map(({ modeId, hover }) => [modeId, hover])).toEqual([
      ['walk', false],
      ['fly', true],
    ]);
    const flying = map({ speed: { walk: '30 ft.', fly: '30 ft.' } }).speeds;
    expect(flying.map(({ hover }) => hover)).toEqual([false, false]);
    const hoverFalse = map({ speed: { walk: '30 ft.', fly: '30 ft.', hover: false } }).speeds;
    expect(hoverFalse.map(({ hover }) => hover)).toEqual([false, false]);
  });

  it('refuses a way to move it does not know', () => {
    expect(() => map({ speed: { walk: '30 ft.', teleport: '30 ft.' } })).toThrow(
      'Monster "goblin" has the unsupported speed "teleport"',
    );
  });

  it.each([['30 feet'], ['30 ft. more'], ['x ft.'], ['2.5 ft.'], ['ft.'], ['']])(
    'refuses the distance "%s"',
    (distance) => {
      expect(() => map({ speed: { walk: distance } })).toThrow(
        `Monster "goblin" has the unreadable distance "${distance}"`,
      );
    },
  );

  it('replaces the speeds with the fix data, with the form each is had in', () => {
    const fixed: ClassFixes = {
      ...fixes,
      monsterSpeeds: {
        goblin: [
          { mode: 'walk', metres: 9, note: null },
          { mode: 'walk', metres: 12, note: 'solo en forma de lobo' },
        ],
      },
    };
    expect(map({ speed: { fly: '99 ft.' } }, {}, fixed).speeds).toEqual([
      { modeId: 'walk', metres: 9, hover: false, note: null },
      { modeId: 'walk', metres: 12, hover: false, note: 'solo en forma de lobo' },
    ]);
  });
});

describe('senses', () => {
  it('lists the senses in metres, in the order of the Spanish names', () => {
    const { senses, passivePerception } = map({
      senses: {
        truesight: '30 ft.',
        darkvision: '60 ft.',
        blindsight: '10 ft.',
        tremorsense: '5 ft.',
        passive_perception: 14,
      },
    });
    expect(senses).toEqual([
      { senseId: 'tremorsense', metres: 1.5 },
      { senseId: 'blindsight', metres: 3 },
      { senseId: 'darkvision', metres: 18 },
      { senseId: 'truesight', metres: 9 },
    ]);
    expect(passivePerception).toBe(14);
  });

  it('has no senses besides the passive Perception', () => {
    expect(map({ senses: { passive_perception: 10 } }).senses).toEqual([]);
  });

  it('refuses a sense it does not know', () => {
    expect(() => map({ senses: { x_ray: '60 ft.', passive_perception: 9 } })).toThrow(
      'Monster "goblin" has the unsupported sense "x_ray"',
    );
  });

  it('refuses a passive Perception that is not a number', () => {
    expect(() => map({ senses: { darkvision: '60 ft.' } })).toThrow(
      'Monster "goblin" has no passive Perception',
    );
    expect(() => map({ senses: { passive_perception: '9' } })).toThrow(
      'Monster "goblin" has no passive Perception',
    );
  });
});

describe('abilities and skills', () => {
  it('derives each modifier from its score, rounding down', () => {
    const modifiers = (scores: Partial<RawMonster>) =>
      map(scores).abilities.map(({ modifier }) => modifier);
    expect(
      modifiers({
        strength: 1,
        dexterity: 9,
        constitution: 10,
        intelligence: 11,
        wisdom: 20,
        charisma: 30,
      }),
    ).toEqual([-5, -1, 0, 0, 5, 10]);
  });

  it('reads each score from its own field', () => {
    const scores = map({
      strength: 11,
      dexterity: 12,
      constitution: 13,
      intelligence: 14,
      wisdom: 15,
      charisma: 16,
    }).abilities.map(({ abilityId, score }) => [abilityId, score]);
    expect(scores).toEqual([
      ['str', 11],
      ['dex', 12],
      ['con', 13],
      ['int', 14],
      ['wis', 15],
      ['cha', 16],
    ]);
  });

  it('takes the saving throw bonus from the proficiencies, and the modifier otherwise', () => {
    const saves = map({
      proficiencies: [
        { value: 5, proficiency: { index: 'saving-throw-con' } },
        { value: 7, proficiency: { index: 'saving-throw-wis' } },
        { value: 6, proficiency: { index: 'skill-stealth' } },
      ],
    }).abilities.map(({ save }) => save);
    expect(saves).toEqual([-1, 2, 5, 0, 7, -1]);
    const all = map({
      proficiencies: ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((id, value) => ({
        value: value + 20,
        proficiency: { index: `saving-throw-${id}` },
      })),
    }).abilities.map(({ save }) => save);
    expect(all).toEqual([20, 21, 22, 23, 24, 25]);
  });

  it('sorts the skills as their Spanish names sort', () => {
    const skills = map({
      proficiencies: [
        { value: 6, proficiency: { index: 'skill-stealth' } },
        { value: 4, proficiency: { index: 'skill-perception' } },
        { value: 3, proficiency: { index: 'skill-athletics' } },
        { value: 2, proficiency: { index: 'skill-acrobatics' } },
      ],
    }).skills;
    expect(skills).toEqual([
      { skillId: 'acrobatics', bonus: 2 },
      { skillId: 'athletics', bonus: 3 },
      { skillId: 'perception', bonus: 4 },
      { skillId: 'stealth', bonus: 6 },
    ]);
  });

  it('refuses a skill without a Spanish name and a proficiency it does not know', () => {
    expect(() =>
      map({ proficiencies: [{ value: 6, proficiency: { index: 'skill-juggling' } }] }),
    ).toThrow(MissingTranslationError);
    expect(() =>
      map({ proficiencies: [{ value: 6, proficiency: { index: 'tool-thieves-tools' } }] }),
    ).toThrow('Monster "goblin" has the unsupported proficiency "tool-thieves-tools"');
  });
});

describe('damage and conditions', () => {
  it('lists each kind of damage in the order of the profile', () => {
    const monster = map({
      damage_vulnerabilities: ['thunder', 'acid'],
      damage_resistances: ['poison', 'bludgeoning', 'fire'],
      damage_immunities: ['lightning', 'cold'],
    });
    expect(monster.damageVulnerabilities).toEqual([
      { damageTypeId: 'acid' },
      { damageTypeId: 'thunder' },
    ]);
    expect(monster.damageResistances).toEqual([
      { damageTypeId: 'bludgeoning' },
      { damageTypeId: 'fire' },
      { damageTypeId: 'poison' },
    ]);
    expect(monster.damageImmunities).toEqual([
      { damageTypeId: 'cold' },
      { damageTypeId: 'lightning' },
    ]);
  });

  it('puts the notes of the data after the types, in Spanish', () => {
    const monster = map({
      damage_resistances: ['piercing damage from weapons', 'cold', 'acid'],
    });
    expect(monster.damageResistances).toEqual([
      { damageTypeId: 'acid' },
      { damageTypeId: 'cold' },
      { note: 'daño perforante de armas' },
    ]);
  });

  it('refuses a note without Spanish text', () => {
    expect(() => map({ damage_immunities: ['something odd'] })).toThrow(MissingTranslationError);
  });

  it('lists the condition immunities in the order of the profile, with their notes', () => {
    const conditions = map({
      condition_immunities: [
        { index: 'poisoned' },
        { index: 'charmed', note: 'with Mind Blank' },
        { index: 'grappled' },
      ],
    }).conditionImmunities;
    expect(conditions).toEqual([
      { conditionId: 'grappled', note: null },
      { conditionId: 'poisoned', note: null },
      { conditionId: 'charmed', note: 'con mente en blanco' },
    ]);
  });

  it('refuses a condition it does not know and a note without Spanish text', () => {
    expect(() => map({ condition_immunities: [{ index: 'bored' }] })).toThrow(
      'Monster "goblin" has the unsupported condition "bored"',
    );
    expect(() => map({ condition_immunities: [{ index: 'charmed', note: 'sometimes' }] })).toThrow(
      MissingTranslationError,
    );
  });
});

describe('languageIdsIn', () => {
  const ids = ['common', 'goblin', 'deep-speech', 'thieves-cant', 'abyssal', 'infernal'];

  it('finds the languages in the order the text names them', () => {
    expect(languageIdsIn('Deep Speech; telepathy 120 ft.', ids)).toEqual(['deep-speech']);
    expect(languageIdsIn('Common', ['common'])).toEqual(['common']);
    expect(languageIdsIn('Undercommon, Commoner', ['common'])).toEqual([]);
    expect(languageIdsIn('Understands Infernal, Common and Abyssal but cannot speak', ids)).toEqual(
      ['infernal', 'common', 'abyssal'],
    );
    expect(languageIdsIn('Goblin, Common', ids)).toEqual(['goblin', 'common']);
  });

  it('matches whole words in a language of two words', () => {
    expect(languageIdsIn('Thieves’ Cant', ids)).toEqual(['thieves-cant']);
    expect(languageIdsIn("Thieves' Cant", ids)).toEqual(['thieves-cant']);
    expect(languageIdsIn('Deep and Speech', ids)).toEqual([]);
    expect(languageIdsIn('Deep', ids)).toEqual([]);
    expect(languageIdsIn('Speech Deep', ids)).toEqual([]);
  });

  it('ignores what is no language of the profile', () => {
    expect(languageIdsIn('None', ids)).toEqual([]);
    expect(languageIdsIn('Gnoll', ids)).toEqual([]);
    expect(languageIdsIn('Commonly', ids)).toEqual([]);
    expect(languageIdsIn('Common plus one other language', ids)).toEqual(['common']);
    expect(languageIdsIn('All', ids)).toEqual([]);
  });

  it('finds a language at the very start and at the very end of the text', () => {
    expect(languageIdsIn('Common', ids)).toEqual(['common']);
    expect(languageIdsIn('telepathy Abyssal', ids)).toEqual(['abyssal']);
    expect(languageIdsIn('Abyssal telepathy', ids)).toEqual(['abyssal']);
  });
});

describe('monsterSources and mapMonsters', () => {
  const orc: RawMonster = { ...goblin, index: 'orc' };
  const werewolfForm: RawMonster = { ...goblin, index: 'werewolf-human' };
  const werewolf: RawMonster = { ...goblin, index: 'werewolf' };
  const withForms: ClassFixes = {
    ...fixes,
    monsterForms: { 'werewolf-human': 'werewolf' },
    monsterRecords: { werewolf },
  };

  it('drops the forms the data lists apart and adds the records of the fix data', () => {
    expect(monsterSources([goblin, werewolfForm], withForms).map(({ index }) => index)).toEqual([
      'goblin',
      'werewolf',
    ]);
  });

  it('keeps every monster when there is nothing to fix', () => {
    expect(monsterSources([goblin, orc], fixes)).toEqual([goblin, orc]);
  });

  it('refuses a record filed under another id', () => {
    const wrong: ClassFixes = { ...fixes, monsterRecords: { wolf: werewolf } };
    expect(() => monsterSources([goblin], wrong)).toThrow(
      'Monster "wolf" is filed as the record "werewolf"',
    );
  });

  it('refuses a record of a monster the data already has', () => {
    const twice: ClassFixes = { ...fixes, monsterRecords: { goblin } };
    expect(() => monsterSources([goblin], twice)).toThrow(
      'Monster "goblin" is in the data and in the fix records',
    );
  });

  it('maps every monster, sorted by id', () => {
    const all: ClassFixes = {
      ...fixes,
      monsterInitiatives: { goblin: [2, 12], orc: [1, 11], werewolf: [3, 13] },
      monsterForms: withForms.monsterForms,
      monsterRecords: withForms.monsterRecords,
    };
    const glossary = makeGlossary();
    const texts = {
      ...glossary,
      monsters: { goblin: goblinText, orc: goblinText, werewolf: goblinText },
    };
    const monsters = mapMonsters([orc, goblin, werewolfForm], languageIds, texts, all);
    expect(monsters.map(({ id }) => id)).toEqual(['goblin', 'orc', 'werewolf']);
  });
});

describe('splitMonsters and mapMonsterIndex', () => {
  const at = (id: string, rating: number) => ({
    ...map({ challenge_rating: rating }),
    id,
  });

  it('names the files from one', () => {
    expect(MONSTER_FILE_LIMITS).toEqual([0.5, 2, 5, 30]);
    expect(monsterFileName(0)).toBe('monsters-1');
    expect(monsterFileName(3)).toBe('monsters-4');
  });

  it('files each monster under the first limit it does not exceed', () => {
    const monsters = [
      at('a', 0),
      at('b', 0.5),
      at('c', 1),
      at('d', 2),
      at('e', 2.5),
      at('f', 5),
      at('g', 6),
      at('h', 30),
    ];
    const files = splitMonsters(monsters);
    expect(Object.keys(files)).toEqual(['monsters-1', 'monsters-2', 'monsters-3', 'monsters-4']);
    expect(Object.values(files).map((list) => list.map(({ id }) => id))).toEqual([
      ['a', 'b'],
      ['c', 'd'],
      ['e', 'f'],
      ['g', 'h'],
    ]);
  });

  it('keeps empty files', () => {
    expect(splitMonsters([])).toEqual({
      'monsters-1': [],
      'monsters-2': [],
      'monsters-3': [],
      'monsters-4': [],
    });
  });

  it('refuses a monster beyond the last limit', () => {
    expect(() => splitMonsters([at('big', 31)])).toThrow(
      'Monster "big" has a challenge rating beyond the last file',
    );
  });

  it('indexes the monsters with what a list shows', () => {
    const index = mapMonsterIndex([
      map({ size: 'Medium or small', type: 'swarm of tiny beasts', challenge_rating: 2 }),
    ]);
    expect(index).toEqual([
      {
        id: 'goblin',
        name: 'Goblin',
        challengeRating: 2,
        type: 'beast',
        sizes: ['medium', 'small'],
        swarmSize: 'tiny',
      },
    ]);
  });
});

describe('assertMonsterTextsUsed', () => {
  const glossary = { ...makeGlossary(), monsterNotes: {} };
  const check = (extra: Partial<ClassFixes> = {}, raw: readonly RawMonster[] = [goblin]) =>
    assertMonsterTextsUsed(raw, glossary, { ...fixes, ...extra });

  const text = (notes: Record<string, { name: string }>) => ({ ...glossary, monsterNotes: notes });

  it('accepts text and fixes that all match a monster', () => {
    expect(() => check()).not.toThrow();
  });

  it('refuses the Spanish text of a monster the data does not have', () => {
    expect(() => assertMonsterTextsUsed([], glossary, fixes)).toThrow(
      'The Spanish text of monster "goblin" matches no monster',
    );
  });

  it('refuses a fix for a monster that is not there', () => {
    expect(() => check({ monsterInitiatives: { goblin: [2, 12], ghost: [0, 10] } })).toThrow(
      'The initiative fix of "ghost" matches no monster',
    );
    expect(() =>
      check({ monsterSpeeds: { ghost: [{ mode: 'walk', metres: 3, note: null }] } }),
    ).toThrow('The speeds fix of "ghost" matches no monster');
  });

  it('accepts a form of the data that belongs to a record', () => {
    const werewolf: RawMonster = { ...goblin, index: 'werewolf' };
    expect(() =>
      check({ monsterForms: { orc: 'werewolf' }, monsterRecords: { werewolf } }, [
        goblin,
        { ...goblin, index: 'orc' },
      ]),
    ).not.toThrow();
  });

  it('refuses the fix of a form the data does not list, and a form without a record', () => {
    expect(() => check({ monsterForms: { 'goblin-form': 'goblin' }, monsterRecords: {} })).toThrow(
      'The form fix of "goblin-form" matches no monster of the data',
    );
    expect(() =>
      check({ monsterForms: { orc: 'ghost' }, monsterRecords: {} }, [
        goblin,
        { ...goblin, index: 'orc' },
      ]),
    ).toThrow('The form "orc" belongs to "ghost", which has no record');
  });

  it('refuses a note that no monster uses, and accepts one that does', () => {
    expect(() =>
      assertMonsterTextsUsed([goblin], text({ 'with Mind Blank': { name: 'x' } }), fixes),
    ).toThrow('The Spanish text of the note "with Mind Blank" matches no monster');
    const notes = text({
      'with Mind Blank': { name: 'x' },
      other: { name: 'y' },
      third: { name: 'z' },
    });
    const raw: RawMonster = {
      ...goblin,
      damage_vulnerabilities: ['other'],
      damage_resistances: [],
      damage_immunities: [],
      condition_immunities: [{ index: 'charmed', note: 'with Mind Blank' }, { index: 'prone' }],
    };
    expect(() => assertMonsterTextsUsed([raw], notes, fixes)).toThrow(
      'The Spanish text of the note "third" matches no monster',
    );
    const resisting: RawMonster = { ...raw, damage_resistances: ['third'] };
    expect(() => assertMonsterTextsUsed([resisting], notes, fixes)).not.toThrow();
    const immune: RawMonster = { ...raw, damage_immunities: ['third'] };
    expect(() => assertMonsterTextsUsed([immune], notes, fixes)).not.toThrow();
  });
});

describe('MonsterDataError', () => {
  it('names itself', () => {
    expect(new MonsterDataError('x', 'is odd').name).toBe('MonsterDataError');
  });
});
