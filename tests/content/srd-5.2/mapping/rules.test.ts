import { describe, expect, it } from 'vitest';
import { CONDITION_IDS } from '../../../../src/content/srd-5.2/mapping/creatures';
import type { Glossary } from '../../../../src/content/srd-5.2/mapping/glossary';
import {
  assertRuleTextsUsed,
  linkedIds,
  mapRuleEntries,
  mapRuleSections,
} from '../../../../src/content/srd-5.2/mapping/rules';
import { makeGlossary } from './glossaryFixture';

const glossary = makeGlossary();
const withRules = (rules: Glossary['rules']): Glossary => ({ ...glossary, rules });
const idsByName = new Map([
  ['Agarrado', 'grappled'],
  ['Derribado', 'prone'],
  ['Estado', 'condition'],
  ['Velocidad excavando', 'burrow-speed'],
]);

describe('linkedIds', () => {
  it('reads the names quoted after the cross reference, in order', () => {
    expect(linkedIds('x', 'Algo. Consulta también “Derribado” y “Agarrado”.', idsByName)).toEqual([
      'prone',
      'grappled',
    ]);
  });

  it('ignores quotes before the cross reference', () => {
    expect(linkedIds('x', 'Dice “Agarrado”. Consulta también “Derribado”.', idsByName)).toEqual([
      'prone',
    ]);
  });

  it('ignores the chapters and parts of a chapter that it points to', () => {
    const text =
      'Consulta también el capítulo “Cómo jugar” (“Agarrado”), el apartado “Estado” y “Derribado”.';
    expect(linkedIds('x', text, idsByName)).toEqual(['prone']);
  });

  it('accepts a chapter without a part', () => {
    expect(
      linkedIds('x', 'Consulta también el capítulo “Estado” y “Derribado”.', idsByName),
    ).toEqual(['prone']);
  });

  it('drops a chapter that follows a quote that is never closed', () => {
    expect(linkedIds('x', 'Consulta también “Agarrado, el capítulo “Combate”', idsByName)).toEqual([
      'grappled',
    ]);
  });

  it('tolerates a quote that is never closed', () => {
    expect(linkedIds('x', 'Consulta también “Velocidad excavando, “Agarrado”.', idsByName)).toEqual(
      ['burrow-speed', 'grappled'],
    );
  });

  it('follows the lines that are the name of an entry alone', () => {
    expect(linkedIds('x', 'Lista:\nAgarrado\notra cosa\nDerribado', idsByName)).toEqual([
      'grappled',
      'prone',
    ]);
  });

  it('follows both ways of pointing in the order of the text', () => {
    expect(linkedIds('x', 'Derribado\nConsulta también “Agarrado”.', idsByName)).toEqual([
      'prone',
      'grappled',
    ]);
  });

  it('drops unknown names, repeated ones and the entry itself', () => {
    expect(
      linkedIds(
        'prone',
        'Consulta también “Derribado”, “Nada”, “Agarrado” y “Agarrado”.',
        idsByName,
      ),
    ).toEqual(['grappled']);
  });

  it('gives nothing for a text that points nowhere', () => {
    expect(linkedIds('x', 'Texto sin más.', idsByName)).toEqual([]);
  });
});

describe('mapRuleEntries', () => {
  const rules: Glossary['rules'] = {
    zeta: { name: 'Zeta', tag: null, description: 'Consulta también “Ábaco”.' },
    abaco: { name: 'Ábaco', tag: 'zeta', description: 'Cuenta.' },
    beta: { name: 'Beta', tag: null, description: 'Sin más.' },
  };

  it('sorts by the Spanish name and links the entries', () => {
    expect(mapRuleEntries(withRules(rules), {})).toEqual([
      { id: 'abaco', name: 'Ábaco', tag: 'zeta', seeAlso: [], description: 'Cuenta.' },
      { id: 'beta', name: 'Beta', tag: null, seeAlso: [], description: 'Sin más.' },
      {
        id: 'zeta',
        name: 'Zeta',
        tag: null,
        seeAlso: ['abaco'],
        description: 'Consulta también “Ábaco”.',
      },
    ]);
  });
});

describe('mapRuleEntries aliases', () => {
  it('links the names an alias stands for', () => {
    const rules: Glossary['rules'] = {
      monster: { name: 'Monstruo', tag: null, description: 'Consulta también “PNJ”.' },
      npc: { name: 'Personaje no jugador', tag: null, description: 'Un PNJ.' },
    };
    const entries = mapRuleEntries(withRules(rules), { PNJ: 'npc' });
    expect(entries.find(({ id }) => id === 'monster')?.seeAlso).toEqual(['npc']);
    expect(mapRuleEntries(withRules(rules), {})[0]?.seeAlso).toEqual([]);
  });
});

describe('mapRuleSections', () => {
  it('follows the order and parents of the fixes', () => {
    expect(
      mapRuleSections(glossary, [
        { id: 'combat', parentId: null },
        { id: 'combat-cover', parentId: 'combat', sidebar: true },
      ]),
    ).toEqual([
      {
        id: 'combat',
        parentId: null,
        sidebar: false,
        name: 'Combate',
        description: 'Se lucha.',
      },
      {
        id: 'combat-cover',
        parentId: 'combat',
        sidebar: true,
        name: 'Cobertura',
        description: 'Se oculta.',
      },
    ]);
  });

  it('refuses a section without Spanish text', () => {
    expect(() => mapRuleSections(glossary, [{ id: 'nothing', parentId: null }])).toThrow(
      'The Spanish glossary has no "ruleSections" entry for "nothing"',
    );
  });
});

describe('assertRuleTextsUsed', () => {
  const sections = [
    { id: 'combat', parentId: null },
    { id: 'combat-cover', parentId: 'combat' },
  ];
  const conditions = Object.fromEntries(
    CONDITION_IDS.map((id) => [id, { name: id, tag: 'condition', description: 'x' }]),
  );
  const valid = {
    ...conditions,
    condition: { name: 'Estado', tag: null, description: 'x' },
  };

  it('accepts a coherent glossary', () => {
    expect(() => assertRuleTextsUsed(glossary, sections, {})).not.toThrow();
  });

  it('refuses two entries with the same name', () => {
    const rules = { ...valid, other: { name: 'Estado', tag: null, description: 'x' } };
    expect(() => assertRuleTextsUsed(withRules(rules), sections, {})).toThrow(
      'The Spanish name "Estado" of the rule "other" is not unique',
    );
  });

  it('refuses a tag that matches no entry', () => {
    const rules = { ...valid, other: { name: 'Otro', tag: 'ghost', description: 'x' } };
    expect(() => assertRuleTextsUsed(withRules(rules), sections, {})).toThrow(
      'The rule "other" has the tag "ghost", which matches no rule',
    );
  });

  it('refuses a condition rule that is no condition', () => {
    const rules = { ...valid, other: { name: 'Otro', tag: 'condition', description: 'x' } };
    expect(() => assertRuleTextsUsed(withRules(rules), sections, {})).toThrow(
      'The rule "other" is a condition that matches no condition',
    );
  });

  it('refuses a condition whose rule has another tag', () => {
    const rules = { ...valid, prone: { name: 'Derribado', tag: null, description: 'x' } };
    expect(() => assertRuleTextsUsed(withRules(rules), sections, {})).toThrow(
      'The rule of the condition "prone" has no condition tag',
    );
  });

  it('refuses the text of a section that no fix lists', () => {
    expect(() => assertRuleTextsUsed(glossary, [{ id: 'combat', parentId: null }], {})).toThrow(
      'The Spanish text of the rule section "combat-cover" matches no section',
    );
  });

  it('refuses a section listed twice', () => {
    expect(() =>
      assertRuleTextsUsed(glossary, [...sections, { id: 'combat', parentId: null }], {}),
    ).toThrow('The rule section "combat" is listed twice');
  });

  it('refuses a section that comes before its parent', () => {
    expect(() => assertRuleTextsUsed(glossary, [...sections].reverse(), {})).toThrow(
      'The rule section "combat-cover" comes before its parent "combat"',
    );
  });

  it('refuses a section whose parent is unknown', () => {
    expect(() => assertRuleTextsUsed(glossary, [{ id: 'combat', parentId: 'war' }], {})).toThrow(
      'The rule section "combat" comes before its parent "war"',
    );
  });

  describe('aliases', () => {
    const rules = {
      ...valid,
      monster: { name: 'Monstruo', tag: null, description: 'Consulta también “PNJ”.' },
    };

    it('accepts an alias that a text uses', () => {
      expect(() =>
        assertRuleTextsUsed(withRules(rules), sections, { PNJ: 'monster' }),
      ).not.toThrow();
    });

    it('refuses an alias that is the name of a rule', () => {
      expect(() =>
        assertRuleTextsUsed(withRules(rules), sections, { Monstruo: 'monster' }),
      ).toThrow('The alias "Monstruo" is the name of a rule');
    });

    it('refuses an alias that points to no rule', () => {
      expect(() => assertRuleTextsUsed(withRules(rules), sections, { PNJ: 'ghost' })).toThrow(
        'The alias "PNJ" points to "ghost", which matches no rule',
      );
    });

    it('refuses an alias that no text uses', () => {
      expect(() => assertRuleTextsUsed(withRules(valid), sections, { PNJ: 'condition' })).toThrow(
        'The alias "PNJ" is not used by any text',
      );
    });
  });
});
