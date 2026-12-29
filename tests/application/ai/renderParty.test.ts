import { describe, expect, test } from 'vitest';
import { renderParty } from '../../../src/application/ai/renderParty';
import type { HomebrewItem } from '../../../src/domain/character/Homebrew';
import { classLevels, makeCharacter } from '../../domain/character/characterFixtures';
import { wizardCharacter } from '../../domain/character/creationFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { full } from './contextFixtures';

const TRAITS =
  'Species traits (what the server rolls already counts their resistances, their advantage on saving throws and their luck; the rest is yours): ';

describe('the sheets of the party', () => {
  test('writes a sheet', () => {
    const aldara = makeCharacter({
      hitPoints: { current: 4, temporary: 3 },
      proficiencies: {
        skillIds: ['athletics'],
        expertiseSkillIds: [],
        toolIds: [],
        backgroundToolId: null,
        languageIds: [],
        weaponIds: [],
      },
      equipment: [
        { itemId: 'longsword', quantity: 1, equipped: true },
        { itemId: 'rope', quantity: 2, equipped: false },
      ],
      keepsakes: [
        { name: 'Llave de bronce', quantity: 1 },
        { name: 'Reloj', quantity: 3 },
      ],
      coins: { gp: 12, sp: 0 },
      personality: { traits: 'Brave', ideals: '', bonds: '', flaws: '', relationships: '' },
    });
    expect(renderParty([{ character: aldara, tokenId: 't-1' }], full, 'm')).toBe(
      [
        '# Party',
        '## "Aldara" (id character-1, token t-1): Humano, Guerrera 1',
        'HP 4/10 (+3 temporary), AC 10, speed 9 m, initiative +0, proficiency +2, passive Perception 10',
        'Abilities: str 10 (+0), dex 10 (+0), con 10 (+0), int 10 (+0), wis 10 (+0), cha 10 (+0)',
        'Saving throws: str +2*, dex +0, con +2*, int +0, wis +0, cha +0',
        'Skills: athletics +2, intimidation +2',
        `${TRAITS}Ingenioso, Diestro, Versátil`,
        'Equipment: longsword (in use), rope x2',
        'Things of the story: "Llave de bronce", "Reloj" x3',
        'Coins: 12 gp',
        'Personality: "Brave"',
      ].join('\n'),
    );
  });

  test('tells the spell that is kept up with its rules, and its level', () => {
    const linesOf = (spellId: string, level = 4) =>
      renderParty(
        [{ character: makeCharacter(), tokenId: null, concentration: { spellId, level } }],
        full,
        'm',
      )
        .split('\n')
        .filter((line) => line.startsWith('Concentrating'));
    const [line, ...more] = linesOf('wall-of-fire');
    const spell = full.spells.find(({ id }) => id === 'wall-of-fire');
    expect(more).toStrictEqual([]);
    expect(line).toContain(`on wall-of-fire, cast at level 4 (${spell?.duration}): "`);
    expect(line).toContain(JSON.stringify(`${spell?.description} ${spell?.higherLevel}`));
    expect(line).toContain('. It is still in force');
    expect(linesOf('gone')[0]).toMatch(/^Concentrating on gone, cast at level 4\. Whoever/);
    expect(linesOf('gone', 0)[0]).toMatch(/^Concentrating on gone, a cantrip\. Whoever/);
    expect(linesOf('blur')[0]).toContain(
      `${JSON.stringify(full.spells.find(({ id }) => id === 'blur')?.description)}. Whoever`,
    );
    expect(renderParty([{ character: makeCharacter(), tokenId: null }], full, 'm')).not.toContain(
      'Concentrating',
    );
  });

  test('names what its species gives it, with the lineage it chose and no other', () => {
    const traitsOf = (speciesId: string, speciesChoices = {}) =>
      renderParty(
        [{ character: makeCharacter({ speciesId, speciesChoices }), tokenId: null }],
        full,
        'm',
      )
        .split('\n')
        .find((line) => line.startsWith('Species traits'))
        ?.split('): ')[1];
    expect(traitsOf('halfling')).toBe(
      'Valiente, Agilidad de mediano, Fortuna, Sigiloso por naturaleza',
    );
    expect(traitsOf('tiefling', { 'fiendish-legacy': 'fiendish-legacy-infernal' })).toBe(
      'Visión en la oscuridad, Legado infernal, Presencia sobrenatural, Infernal',
    );
    expect(traitsOf('elf', { 'keen-senses': 'perception' })).toBe(
      'Visión en la oscuridad, Linaje élfico, Linaje feérico, Sentidos agudos, Trance',
    );
  });

  test('writes the speed of the sheet in the unit of the table', () => {
    const speedOf = (unit: 'm' | 'ft') =>
      /speed ([^,]+),/.exec(
        renderParty([{ character: makeCharacter(), tokenId: null }], full, unit),
      )?.[1];
    expect(speedOf('m')).toBe('9 m');
    expect(speedOf('ft')).toBe('30 ft');
  });

  test('writes a sheet without a token and with spell slots', () => {
    const wizard = wizardCharacter();
    const sheet = renderParty([{ character: wizard, tokenId: null }], full, 'm');
    expect(sheet).toBe(
      [
        '# Party',
        '## "Aldara" (id character-1): Humano, Maga 1',
        'HP 8/8, AC 11, speed 9 m, initiative +3, proficiency +2, passive Perception 12',
        'Abilities: str 8 (-1), dex 12 (+1), con 14 (+2), int 17 (+3), wis 14 (+2), cha 10 (+0)',
        'Saving throws: str -1, dex +1, con +2, int +5*, wis +4*, cha +0',
        'Skills: arcana +5, history +5, insight +4, medicine +4, stealth +3',
        `${TRAITS}Ingenioso, Diestro, Versátil`,
        'Spellcasting (int): spell attack +5, save DC 13, and +3 to the dice of a spell that heals',
        'Cantrips (name, and "whole" and its reach, or attack or save and dice): acid-splash (Salpicadura ácida, whole, an area within 18 m), fire-bolt (Descarga de fuego, whole, within 36 m), light (Luz), mage-hand (Mano de mago), prestidigitation (Prestidigitación)',
        'Spells ready (name, level, and "whole" and its reach, or attack or save and dice): detect-magic (Detectar magia, 1), magic-missile (Proyectil mágico, 1, whole, up to 3 targets within 36 m), shield (Escudo, 1), sleep (Dormir, 1, save)',
        'Spell slots left: level 1: 2 of 2',
        'Can recover magic: when a short rest is over',
        'Equipment: dagger x2, quarterstaff x2, robe x2, spellbook, scholars-pack, calligraphers-supplies, book, parchment x8',
        'Things of the story: none',
        'Coins: 13 gp',
      ].join('\n'),
    );
  });

  test('gives a cantrip the dice of the level of the whole character', () => {
    const warlock = makeCharacter({
      classes: [classLevels('warlock', 3), classLevels('fighter', 2)],
      classFeatureChoices: {
        'warlock-eldritch-invocations': { invocations: ['agonizing-blast'] },
      },
      spells: {
        byClass: { warlock: { cantripIds: ['poison-spray'], preparedIds: [], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    expect(renderParty([{ character: warlock, tokenId: null }], full, 'm')).toContain(
      'poison-spray (Rociada venenosa, attack, 2d12)',
    );
  });

  test('says the sorcery points left with the metamagic they pay, and what magic can come back', () => {
    const linesOf = (over: object) =>
      renderParty([{ character: makeCharacter(over), tokenId: null }], full, 'm')
        .split('\n')
        .filter((line) => /^(Sorcery|Can recover)/.test(line));
    const sorcerer = {
      classes: [classLevels('sorcerer', 5)],
      classFeatureChoices: {
        'sorcerer-metamagic': { metamagic: ['subtle-spell', 'quickened-spell'] },
      },
    };
    expect(linesOf({ ...sorcerer, spentSlots: { 'sorcery-points': 2 } })).toStrictEqual([
      'Sorcery points left 3 of 5; metamagic (cost): subtle-spell (1), quickened-spell (2)',
      'Can recover magic: when a short rest is over',
    ]);
    expect(
      linesOf({ ...sorcerer, spentSlots: { 'sorcerer-sorcerous-restoration': 1 } }),
    ).toHaveLength(1);
    expect(linesOf({ classes: [classLevels('warlock', 2)] })).toStrictEqual([
      'Can recover magic: with a rite of a minute',
    ]);
  });

  test('says which spells it casts without a slot, and how many times are left', () => {
    const free = (classId: string, over: object) =>
      /^Cast without a slot: .*$/m.exec(
        renderParty(
          [
            {
              character: makeCharacter({ classes: [classLevels(classId, 2)], ...over }),
              tokenId: null,
            },
          ],
          full,
          'm',
        ),
      )?.[0];
    expect(free('ranger', { spentSlots: { 'free-hunters-mark': 1 } })).toBe(
      'Cast without a slot: hunters-mark (1 of 2)',
    );
    expect(free('ranger', { spentSlots: { 'free-hunters-mark': 2 } })).toBeUndefined();
    const picked = { 'warlock-eldritch-invocations': { invocations: ['armor-of-shadows'] } };
    expect(free('warlock', { classFeatureChoices: picked })).toBe(
      'Cast without a slot: mage-armor (any time, only on itself)',
    );
  });

  test('writes every dice the text of a spell names, once each', () => {
    const spells = full.spells.map((spell) =>
      spell.id === 'shield' ? { ...spell, description: 'Sufre 10d6, 10d6 más o 2d12.' } : spell,
    );
    const wizard = [{ character: wizardCharacter(), tokenId: null }];
    expect(renderParty(wizard, { ...full, spells }, 'm')).toContain(
      'shield (Escudo, 1, no roll to hit: apply its dice, never attack, 10d6, 2d12)',
    );
  });

  test('says how far a whole spell reaches in the unit of the table, and which come from its caster', () => {
    const { spells, ...rest } = wizardCharacter();
    const wizard = {
      ...rest,
      spells: {
        ...spells,
        byClass: {
          wizard: {
            cantripIds: ['fire-bolt'],
            preparedIds: ['burning-hands', 'chromatic-orb'],
            spellbookIds: ['burning-hands', 'chromatic-orb'],
          },
        },
      },
    };
    const sheet = renderParty([{ character: wizard, tokenId: null }], full, 'ft');
    expect(sheet).toContain('fire-bolt (Descarga de fuego, whole, within 120 ft)');
    expect(sheet).toContain('burning-hands (Manos ardientes, 1, whole, an area from itself)');
    expect(sheet).toContain(
      'chromatic-orb (Orbe cromático, 1, whole, within 90 ft, damage to choose: fire or acid or cold or lightning or thunder or poison)',
    );
  });

  test('calls no spell whole that a feature of its caster changes', () => {
    const warlock = makeCharacter({
      classes: [classLevels('warlock', 5)],
      classFeatureChoices: {
        'warlock-eldritch-invocations': { invocations: ['agonizing-blast'] },
      },
      spells: {
        byClass: { warlock: { cantripIds: ['poison-spray'], preparedIds: [], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    const sheet = renderParty([{ character: warlock, tokenId: null }], full, 'm');
    expect(sheet).toContain('poison-spray (Rociada venenosa, attack, 2d12)');
  });

  test('says that a curse goes with the hits, and when it passes to another', () => {
    const ranger = makeCharacter({
      classes: [classLevels('ranger', 2)],
      spells: {
        byClass: { ranger: { cantripIds: [], preparedIds: [], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    expect(renderParty([{ character: ranger, tokenId: null }], full, 'm')).toContain(
      'hunters-mark (Marca del cazador, 1, whole, on one creature within 27 m, and from then on the server adds its dice to each hit on it, cast again on another creature once that one falls)',
    );
  });

  test('says that a character carries nothing', () => {
    const bare = makeCharacter({ equipment: [], coins: { gp: 0 } });
    expect(renderParty([{ character: bare, tokenId: null }], full, 'm')).toMatch(
      /\nEquipment: none\nThings of the story: none\nCoins: none$/,
    );
  });

  test('says what doing a spell again takes', () => {
    const druid = makeCharacter({
      classes: [classLevels('druid', 5)],
      spells: {
        byClass: {
          druid: {
            cantripIds: [],
            preparedIds: ['flame-blade', 'moonbeam'],
            spellbookIds: [],
          },
        },
        bonusCantripIds: {},
      },
    });
    expect(renderParty([{ character: druid, tokenId: null }], full, 'm')).toMatch(
      /flame-blade \(Hoja de fuego, 2, whole, [^)]*, then again each turn with an action\)/,
    );
  });

  test('says what it has left to heal with and no spell, and only then', () => {
    const member = { character: makeCharacter(), tokenId: null };
    const healing = [
      { id: 'lay-on-hands', left: 7, max: 15, cost: 1 },
      { id: 'cure-poison', left: 7, max: 15, cost: 5 },
    ] as const;
    expect(renderParty([{ ...member, healing }], full, 'm')).toContain(
      '\nHeals with no spell, with heal_with_feature and never with heal or set_condition (left until a rest): lay-on-hands (7 of 15), cure-poison (7 of 15, 5 each time)\n',
    );
    for (const none of [member, { ...member, healing: [] }]) {
      expect(renderParty([none], full, 'm')).not.toContain('Heals with no spell');
    }
  });

  test('says when a smite is cast', () => {
    const paladin = makeCharacter({
      classes: [classLevels('paladin', 2)],
      spells: {
        byClass: { paladin: { cantripIds: [], preparedIds: ['divine-smite'], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    expect(renderParty([{ character: paladin, tokenId: null }], full, 'm')).toContain(
      'divine-smite (Castigo divino, 1, whole, right after it lands a melee attack, on whoever took it)',
    );
  });

  test('says when a snare is cast', () => {
    const ranger = makeCharacter({
      classes: [classLevels('ranger', 2)],
      spells: {
        byClass: {
          ranger: { cantripIds: [], preparedIds: ['ensnaring-strike'], spellbookIds: [] },
        },
        bonusCantripIds: {},
      },
    });
    expect(renderParty([{ character: ranger, tokenId: null }], full, 'm')).toContain(
      'ensnaring-strike (Golpe apresador, 1, whole, right after it hits with a weapon, on whoever took it)',
    );
  });

  test('says which spell burns on', () => {
    const wizard = makeCharacter({
      classes: [classLevels('wizard', 3)],
      spells: {
        byClass: {
          wizard: { cantripIds: [], preparedIds: ['acid-arrow'], spellbookIds: ['acid-arrow'] },
        },
        bonusCantripIds: {},
      },
    });
    expect(renderParty([{ character: wizard, tokenId: null }], full, 'm')).toContain(
      'acid-arrow (Flecha ácida, 2, whole, within 27 m, its damage in later turns too)',
    );
  });

  test('says which spell is a reaction', () => {
    const warlock = makeCharacter({
      classes: [classLevels('warlock', 2)],
      spells: {
        byClass: {
          warlock: {
            cantripIds: ['poison-spray'],
            preparedIds: ['hellish-rebuke'],
            spellbookIds: [],
          },
        },
        bonusCantripIds: {},
      },
    });
    const sheet = renderParty([{ character: warlock, tokenId: null }], full, 'm');
    expect(sheet).toContain(
      'hellish-rebuke (Reprensión infernal, 1, whole, within 18 m, a reaction, right after a creature hurts it, in the turn of any)',
    );
    expect(sheet).toContain('poison-spray (Rociada venenosa, whole, within 9 m)');
  });

  describe('the homebrew items', () => {
    const itemsOf = (...items: HomebrewItem[]) => {
      const character = makeCharacter({ homebrew: items });
      const lines = renderParty([{ character, tokenId: null }], full, 'm').split('\n');
      const at = lines.indexOf('Homebrew items:');
      return at < 0 ? null : lines.slice(at + 1);
    };

    test('say what they do, what they ask in return and what is left of them', () => {
      expect(
        itemsOf(
          homebrew({ id: 'h1' }),
          homebrew({
            id: 'h2',
            name: 'Botas del cobarde',
            baseItemId: 'rope',
            equipped: false,
            effects: [{ kind: 'words', text: 'Al huir no te atacan' }],
            cost: 'Tiemblas un minuto',
            uses: { kind: 'charges', maximum: 3, left: 2, whenSpent: 'gone' },
          }),
        ),
      ).toStrictEqual([
        '- "Cimitarra de escamas" (item h1, made from: Cimitarra, in use): "+1 al ataque y al daño; +1d6 de daño contra criaturas de tipo dragón"',
        '- "Botas del cobarde" (item h2, made from: Cuerda): "Al huir no te atacan"; in return: "Tiemblas un minuto"; Cargas: 2 de 3. Al gastarse, desaparece.',
      ]);
    });

    test('say which are spells', () => {
      expect(
        itemsOf(
          homebrew({
            id: 'h3',
            baseItemId: 'fireball',
            baseKind: 'spell',
            effects: [],
            equipped: false,
          }),
        ),
      ).toStrictEqual([
        '- "Cimitarra de escamas" (spell h3, made from: Bola de fuego): nothing special at this table',
      ]);
    });

    test('that do not count at the table do nothing special, and the ones that vanished are not there', () => {
      const gone = homebrew({
        uses: { kind: 'charges', maximum: 1, left: 0, whenSpent: 'gone' },
      });
      expect(itemsOf(homebrew({ id: 'h1', effects: [] }), gone)).toStrictEqual([
        '- "Cimitarra de escamas" (item h1, made from: Cimitarra, in use): nothing special at this table',
      ]);
      expect(itemsOf(gone)).toBeNull();
      expect(itemsOf()).toBeNull();
    });
  });

  test('lists every class of a multiclass character with its level', () => {
    const character = makeCharacter({
      classes: [classLevels('fighter', 3), classLevels('wizard', 2)],
    });
    const heading = renderParty([{ character, tokenId: null }], full, 'm').split('\n')[1];
    expect(heading).toMatch(/: [^,]+, [^,]+ 3, [^,]+ 2$/);
  });

  test('fails like the rules do for a character of another profile', () => {
    expect(() =>
      renderParty([{ character: makeCharacter({ speciesId: 'ghost' }), tokenId: null }], full, 'm'),
    ).toThrow();
  });
});

describe('the exhaustion of the party', () => {
  const hitLine = (exhaustion?: number) =>
    renderParty(
      [
        {
          character: makeCharacter(),
          tokenId: 't-1',
          ...(exhaustion === undefined ? {} : { exhaustion }),
        },
      ],
      full,
      'm',
    ).split('\n')[2];

  test('is written at the end of the line of the hit points, from the first level', () => {
    expect(hitLine(1)).toBe(
      'HP 1/10, AC 10, speed 9 m, initiative +0, proficiency +2, passive Perception 10, exhaustion 1',
    );
    expect(hitLine(6)).toMatch(/, exhaustion 6$/);
  });

  test('is left out when there is none or it is not known', () => {
    expect(hitLine(0)).not.toContain('exhaustion');
    expect(hitLine()).not.toContain('exhaustion');
  });
});
