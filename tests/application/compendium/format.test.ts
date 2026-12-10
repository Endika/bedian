import { expect, test } from 'vitest';
import {
  ARMOR_CATEGORY_NAMES,
  abilityAbbreviation,
  attunementText,
  damageModifiersText,
  FEAT_CATEGORY_NAMES,
  FEAT_SUBTITLES,
  formatChallengeRating,
  formatKilograms,
  formatMetres,
  formatMoney,
  formatNumber,
  formatSigned,
  joinNames,
  monsterChallengeText,
  monsterSensesText,
  monsterSpeedsText,
  monsterTypeLine,
  nameOf,
  orList,
  prerequisiteText,
  primaryAbilitiesText,
  spellCastingTime,
  spellComponents,
  spellHigherLevelLabel,
  spellSubtitle,
} from '../../../src/application/compendium/format';
import { goblin, lookups, monster, redDragon, spell } from '../../fakes/compendiumData';

test('challenge ratings print fractions', () => {
  expect(formatChallengeRating(0)).toBe('0');
  expect(formatChallengeRating(0.125)).toBe('1/8');
  expect(formatChallengeRating(0.25)).toBe('1/4');
  expect(formatChallengeRating(0.5)).toBe('1/2');
  expect(formatChallengeRating(17)).toBe('17');
});

test('signed numbers use a real minus', () => {
  expect(formatSigned(3)).toBe('+3');
  expect(formatSigned(0)).toBe('+0');
  expect(formatSigned(-2)).toBe('−2');
});

test('numbers use the Spanish separators', () => {
  expect(formatNumber(4.5)).toBe('4,5');
  expect(formatNumber(18000)).toBe('18.000');
  expect(formatNumber(1234.567)).toBe('1234,57');
  expect(formatMetres(7.5)).toBe('7,5 m');
  expect(formatKilograms(0.5)).toBe('0,5 kg');
});

test('money names its currency, or falls back to the id', () => {
  const currencies = [{ id: 'gp', abbreviation: 'po' }];
  expect(formatMoney({ amount: 15, currencyId: 'gp' }, currencies)).toBe('15 po');
  expect(formatMoney({ amount: 3, currencyId: 'xx' }, currencies)).toBe('3 xx');
});

test('names are looked up by id with the id as the fallback', () => {
  const table = [
    { id: 'a', name: 'Alfa' },
    { id: 'b', name: 'Beta' },
  ];
  expect(nameOf(table, 'b')).toBe('Beta');
  expect(nameOf(table, 'z')).toBe('z');
  expect(joinNames(table, ['a', 'b'])).toBe('Alfa, Beta');
  expect(joinNames(table, ['a', 'b'], ' o ')).toBe('Alfa o Beta');
  expect(joinNames(table, [])).toBe('');
  expect(abilityAbbreviation(lookups.abilities, 'str')).toBe('FUE');
  expect(abilityAbbreviation(lookups.abilities, 'xyz')).toBe('xyz');
});

test('spell lines', () => {
  const fireball = spell({ id: 'f', name: 'F', level: 3 });
  const cantrip = spell({ id: 'c', name: 'C', level: 0 });
  expect(spellSubtitle(fireball, 'Evocación')).toBe('Evocación de nivel 3');
  expect(spellSubtitle(cantrip, 'Evocación')).toBe('Truco de evocación');
  expect(spellCastingTime(fireball)).toBe('Acción');
  expect(spellCastingTime(spell({ id: 'r', name: 'R', ritual: true }))).toBe('Acción o ritual');
  expect(spellHigherLevelLabel(cantrip)).toBe('Mejora de truco');
  expect(spellHigherLevelLabel(fireball)).toBe('Con un espacio de nivel superior');
});

test('components list the letters present', () => {
  expect(spellComponents({ verbal: true, somatic: true, material: null })).toBe('V, S');
  expect(spellComponents({ verbal: false, somatic: true, material: null })).toBe('S');
  expect(spellComponents({ verbal: true, somatic: false, material: 'una perla' })).toBe(
    'V, M (una perla)',
  );
  expect(spellComponents({ verbal: false, somatic: false, material: null })).toBe('');
});

test('feat prerequisites', () => {
  const abilities = lookups.abilities;
  expect(prerequisiteText(null, abilities)).toBeNull();
  expect(prerequisiteText({ minLevel: 4, abilityScore: null, featureId: null }, abilities)).toBe(
    'Nivel 4',
  );
  expect(
    prerequisiteText(
      { minLevel: null, abilityScore: { abilities: ['int', 'wis'], minimum: 13 }, featureId: null },
      abilities,
    ),
  ).toBe('Inteligencia o Sabiduría 13 o más');
  expect(
    prerequisiteText(
      { minLevel: null, abilityScore: null, featureId: 'fighting-style' },
      abilities,
    ),
  ).toBe('Estilo de combate');
  expect(
    prerequisiteText({ minLevel: null, abilityScore: null, featureId: 'spellcasting' }, abilities),
  ).toBe('Lanzamiento de conjuros');
  expect(
    prerequisiteText({ minLevel: null, abilityScore: null, featureId: 'other' }, abilities),
  ).toBe('Un rasgo de clase');
  expect(
    prerequisiteText(
      {
        minLevel: 19,
        abilityScore: { abilities: ['str'], minimum: 15 },
        featureId: 'spellcasting',
      },
      abilities,
    ),
  ).toBe('Nivel 19; Fuerza 15 o más; Lanzamiento de conjuros');
  expect(FEAT_CATEGORY_NAMES.origin).toBe('De origen');
});

test('the type line of a stat block', () => {
  expect(monsterTypeLine(redDragon, lookups)).toBe('Dragón Enorme (cromático), caótico malvado');
  expect(
    monsterTypeLine(monster({ id: 'b', name: 'B', sizes: ['medium', 'small'] }), lookups),
  ).toBe('Humanoide Mediano o Pequeño, neutral');
  expect(
    monsterTypeLine(
      monster({ id: 's', name: 'S', type: 'beast', sizes: ['large'], swarmSize: 'tiny' }),
      lookups,
    ),
  ).toBe('Bestia Grande (enjambre de criaturas de tamaño Diminuto), neutral');
  expect(monsterTypeLine(goblin, lookups)).toBe('Humanoide Pequeño (goblinoide), neutral malvado');
});

test('damage modifiers name the type or give the note', () => {
  expect(damageModifiersText([], lookups)).toBe('');
  expect(
    damageModifiersText([{ damageTypeId: 'fire' }, { note: 'armas no mágicas' }], lookups),
  ).toBe('Fuego, armas no mágicas');
});

test('speeds leave the walking mode unnamed', () => {
  expect(monsterSpeedsText(redDragon, lookups)).toBe(
    '12 m, Volar 24 m (levitar) (solo en su guarida)',
  );
  expect(
    monsterSpeedsText(
      monster({
        id: 'm',
        name: 'M',
        speeds: [
          { modeId: 'climb', metres: 4.5, hover: false, note: null },
          { modeId: 'fly', metres: 9, hover: true, note: null },
        ],
      }),
      lookups,
    ),
  ).toBe('Trepar 4,5 m, Volar 9 m (levitar)');
});

test('senses end with the passive perception', () => {
  expect(monsterSensesText(redDragon, lookups)).toBe(
    'Visión ciega 18 m, Escucha todo, Percepción pasiva 23',
  );
  expect(monsterSensesText(monster({ id: 'm', name: 'M' }), lookups)).toBe('Percepción pasiva 10');
});

test('the challenge line gives the experience, and the lair value when there is one', () => {
  expect(monsterChallengeText(redDragon)).toBe('17 (PX 18.000, o 20.000 en guarida)');
  expect(monsterChallengeText(goblin)).toBe('1/4 (PX 50)');
});

test('attunement says whether it is needed and by whom', () => {
  expect(attunementText(null)).toBe('No la requiere');
  expect(attunementText({ restriction: null })).toBe('Sí');
  expect(attunementText({ restriction: 'un druida' })).toBe('Sí, por un druida');
});

test('feat subtitles', () => {
  expect(FEAT_SUBTITLES).toEqual({
    origin: 'Dote de origen',
    general: 'Dote general',
    'fighting-style': 'Dote de estilo de combate',
    'epic-boon': 'Dote de don épico',
  });
});

test('primary abilities join with "y" when all are needed and "o" for any', () => {
  const abilities = lookups.abilities;
  const two = ['str', 'dex'] as const;
  expect(
    primaryAbilitiesText({ primaryAbilities: two, primaryAbilityMode: 'any' }, abilities),
  ).toBe('Fuerza o Destreza');
  expect(
    primaryAbilitiesText({ primaryAbilities: two, primaryAbilityMode: 'all' }, abilities),
  ).toBe('Fuerza y Destreza');
  expect(
    primaryAbilitiesText({ primaryAbilities: ['int'], primaryAbilityMode: 'all' }, abilities),
  ).toBe('Inteligencia');
});

test('lists alternatives the Spanish way', () => {
  expect(orList(['A'])).toBe('A');
  expect(orList(['A', 'B'])).toBe('A o B');
  expect(orList(['A', 'B', 'C'])).toBe('A, B o C');
});

test('a monster with several tags lists them all', () => {
  expect(
    monsterTypeLine(
      monster({ id: 't', name: 'T', type: 'humanoid', tags: ['elfo', 'goblinoide'] }),
      lookups,
    ),
  ).toContain('(elfo, goblinoide)');
});

test('armor categories have their Spanish names', () => {
  expect(ARMOR_CATEGORY_NAMES).toStrictEqual({
    light: 'Ligera',
    medium: 'Media',
    heavy: 'Pesada',
    shield: 'Escudo',
  });
});
