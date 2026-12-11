import { describe, expect, test } from 'vitest';
import { equipmentBookOf } from '../../../../src/application/character/wizard/books';
import {
  clearDraft,
  DRAFT_STORAGE_KEY,
  readDraft,
  saveDraft,
} from '../../../../src/application/character/wizard/draftStorage';
import { issueMessage } from '../../../../src/application/character/wizard/issueMessages';
import { genderedName, nameOfSubject } from '../../../../src/application/character/wizard/names';
import {
  STEP_OF_ISSUE,
  STEP_TITLES,
  stepOfIssue,
  stepStatuses,
  stepsFor,
} from '../../../../src/application/character/wizard/steps';
import {
  validateDraft,
  type WizardIssue,
  type WizardIssueCode,
} from '../../../../src/application/character/wizard/validate';
import { fighterActions, freshState, play, profile, wizardActions } from './wizardHarness';

const memory = (initial?: string) => {
  const store = new Map<string, string>(
    initial === undefined ? [] : [[DRAFT_STORAGE_KEY, initial]],
  );
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  };
};

describe('the stored draft', () => {
  test('what is saved is read back, and cleared', () => {
    const state = play(fighterActions);
    const storage = memory();
    expect(readDraft(storage, 'u1')).toEqual({ kind: 'none' });
    saveDraft(storage, state, 'u1');
    expect(readDraft(storage, 'u1')).toEqual({ kind: 'found', state });
    expect(JSON.parse(storage.store.get('bedian.characterDraft.v1') as string).version).toBe(1);
    clearDraft(storage);
    expect(readDraft(storage, 'u1')).toEqual({ kind: 'none' });
  });

  test('garbage, the wrong shape and another version are corrupt', () => {
    const { cleared: _cleared, ...stored } = freshState();
    const valid = JSON.parse(JSON.stringify({ ...stored, version: 1, userId: 'u1' }));
    expect(readDraft(memory('{not json'), 'u1').kind).toBe('corrupt');
    expect(readDraft(memory('{"version":1}'), 'u1').kind).toBe('corrupt');
    expect(readDraft(memory(JSON.stringify({ ...valid, version: 2 })), 'u1').kind).toBe('corrupt');
    expect(readDraft(memory(JSON.stringify({ ...valid, step: 'nowhere' })), 'u1').kind).toBe(
      'corrupt',
    );
    expect(readDraft(memory(JSON.stringify(valid)), 'u1').kind).toBe('found');
  });

  test('a browser that refuses, or has no storage, never breaks it', () => {
    const refusing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(readDraft(refusing, 'u1')).toEqual({ kind: 'none' });
    expect(readDraft(null, 'u1')).toEqual({ kind: 'none' });
    expect(() => saveDraft(refusing, freshState(), 'u1')).not.toThrow();
    expect(() => clearDraft(refusing)).not.toThrow();
    expect(() => saveDraft(null, freshState(), 'u1')).not.toThrow();
    expect(() => clearDraft(null)).not.toThrow();
  });
});

describe('names', () => {
  test('a class takes the form of the gender, the masculine one before it is chosen', () => {
    const name = { masculine: 'Guerrero', feminine: 'Guerrera', neutral: 'Guerrere' };
    expect(genderedName(name, null)).toBe('Guerrero');
    expect(genderedName(name, 'feminine')).toBe('Guerrera');
    expect(genderedName(name, 'neutral')).toBe('Guerrere');
  });

  test('a subject is named by whatever table holds it', () => {
    expect(nameOfSubject(profile, 'str', null)).toBe('Fuerza');
    expect(nameOfSubject(profile, 'arcana', null)).toBe('Conocimiento arcano');
    expect(nameOfSubject(profile, 'fighter', 'feminine')).toBe('Guerrera');
    expect(nameOfSubject(profile, 'fighter', null)).toBe('Guerrero');
    expect(nameOfSubject(profile, 'something-else', null)).toBe('eso');
    expect(nameOfSubject(profile, 'human', 'feminine')).toBe('Humana');
    expect(nameOfSubject(profile, 'human', null)).toBe('Humano');
    expect(nameOfSubject(profile, 'acolyte', 'neutral')).toBe('Acólite');
    expect(nameOfSubject(profile, 'cleric-divine-order.order', null)).toBe('Orden divina');
  });
});

describe('the problems of a draft', () => {
  const codes = Object.keys(STEP_OF_ISSUE) as WizardIssueCode[];

  test('every code has a message in Spanish that never leaks ids or internals', () => {
    for (const code of codes) {
      const text = issueMessage(
        { code, subject: 'cantrips', severity: 'error', expected: 2 },
        profile,
        null,
      );
      expect(text.length, code).toBeGreaterThan(20);
      expect(text, code).not.toMatch(/undefined|\[object|NaN/);
      expect(text, code).toMatch(/[.!?»]$/);
    }
  });

  test('a message names what it is about and the count it expected', () => {
    const skills = issueMessage(
      { code: 'cantrip-count-mismatch', subject: 'cantrips', severity: 'error', expected: 2 },
      profile,
      null,
    );
    expect(skills).toContain('2');
    const redundant = issueMessage(
      { code: 'skill-redundant', subject: 'arcana', severity: 'warning' },
      profile,
      null,
    );
    expect(redundant).toContain('Conocimiento arcano');
  });

  test('every code has a step that exists', () => {
    for (const code of codes) expect(Object.keys(STEP_TITLES)).toContain(STEP_OF_ISSUE[code]);
  });
});

describe('steps', () => {
  test('the spells step exists only for a class that casts or a feat that gives spells', () => {
    const without = ['class', 'origin', 'abilities', 'proficiencies', 'equipment', 'identity'];
    expect(stepsFor(play([]).draft, profile)).toEqual(without);
    expect(stepsFor(play(fighterActions).draft, profile)).toEqual(without);
    expect(stepsFor(play(wizardActions).draft, profile)).toContain('spells');
    const sage = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-background', backgroundId: 'sage' },
    ]);
    expect(stepsFor(sage.draft, profile)).toContain('spells');
  });

  test('each step shows as current, pending, complete or invalid', () => {
    const steps = stepsFor(play([]).draft, profile);
    const state = {
      ...freshState(),
      step: 'abilities' as const,
      visited: ['class', 'origin', 'abilities'] as const,
    };
    const issues = [
      { code: 'no-class', subject: 'class', severity: 'error' },
      { code: 'skill-redundant', subject: 'arcana', severity: 'warning' },
    ] as const;
    expect(stepStatuses({ ...state, visited: [...state.visited] }, steps, issues)).toEqual({
      class: 'invalid',
      origin: 'complete',
      abilities: 'current',
      proficiencies: 'pending',
      equipment: 'pending',
      identity: 'pending',
    });
  });
});

describe('the equipment book', () => {
  test('it lists the catalogue the packages are written about', () => {
    const book = equipmentBookOf(profile);
    expect(book).toBeDefined();
  });
});

describe('the draft of another person', () => {
  test('is not read, and what is saved is only for its owner', () => {
    const storage = memory();
    saveDraft(storage, play(fighterActions), 'ana');
    expect(readDraft(storage, 'ana').kind).toBe('found');
    expect(readDraft(storage, 'bea')).toEqual({ kind: 'none' });
  });
});

describe('messages with a composite or unusual subject', () => {
  const IDS = /[a-z]+-[a-z]+/;
  const subjects = [
    'cleric-divine-order.order',
    'cleric-divine-order',
    'cleric',
    'arcana',
    'human',
    'fighter-fighting-style',
    'magic-initiate',
    'guidance',
    'rogue-thieves-cant.language',
    'not-in-any-table',
  ];

  const withIds = (Object.keys(STEP_OF_ISSUE) as WizardIssueCode[]).filter(
    (code) => code !== 'point-buy-over-budget',
  );
  const subjectsOf = (code: WizardIssueCode): readonly string[] =>
    code === 'feat-choice-count-mismatch'
      ? ['cantrips', 'spells', 'proficiencies']
      : code === 'equipment-package-unknown'
        ? ['class', 'background']
        : code === 'feature-choice-count-mismatch'
          ? [...subjects, 'feats']
          : subjects;

  test('never show an id, whatever the code and the subject', () => {
    for (const code of withIds) {
      for (const subject of subjectsOf(code)) {
        for (const severity of ['error', 'warning'] as const) {
          const text = issueMessage({ code, subject, severity, expected: 2 }, profile, null);
          expect(text, `${code} ${subject}`).not.toMatch(IDS);
        }
      }
    }
  });

  test('never say undefined, or name something as "eso", with or without a count', () => {
    for (const code of withIds) {
      for (const subject of subjectsOf(code).filter((one) => one !== 'not-in-any-table')) {
        for (const expected of [undefined, 2]) {
          const issue = { code, subject, severity: 'error' } as const;
          const text = issueMessage(
            expected === undefined ? issue : { ...issue, expected },
            profile,
            null,
          );
          expect(text, `${code} ${subject} ${expected}`).not.toMatch(/undefined|«eso»/);
        }
      }
    }
  });

  test('a feat that a class feature asks for and was not picked says so, and counts are worded', () => {
    const asked = {
      code: 'feature-choice-count-mismatch',
      subject: 'feats',
      severity: 'error',
    } as const;
    expect(issueMessage(asked, profile, null)).toBe(
      'Un rasgo de tu clase espera una dote: elige la que te ofrece, por ejemplo tu estilo de combate.',
    );
    const options = { ...asked, subject: 'fighter-fighting-style.style' };
    expect(issueMessage({ ...options, expected: 1 }, profile, null)).toBe(
      'Las opciones de «Estilo de combate» no salen a cuenta: debes elegir exactamente 1 opción.',
    );
    expect(issueMessage({ ...options, expected: 2 }, profile, null)).toBe(
      'Las opciones de «Estilo de combate» no salen a cuenta: debes elegir exactamente 2 opciones.',
    );
    expect(issueMessage(options, profile, null)).toBe(
      'Las opciones de «Estilo de combate» no salen a cuenta: debes elegir el número que se pide de opciones.',
    );
  });

  test('the wording of the copy that was fixed', () => {
    const say = (code: WizardIssueCode, subject: string) =>
      issueMessage({ code, subject, severity: 'error' }, profile, null);
    expect(say('equipment-package-unknown', 'class')).toBe(
      'Tu mochila sigue vacía: elige un paquete de equipo de tu clase.',
    );
    expect(say('equipment-package-unknown', 'background')).toBe(
      'Tu mochila sigue vacía: elige un paquete de equipo de tu trasfondo.',
    );
    expect(say('equipment-missing', 'gaming-sets')).toBe(
      'Tu mochila espera una decisión: falta elegir un objeto de «Juegos».',
    );
    expect(say('expertise-not-proficient', 'arcana')).toBe(
      'La pericia solo mejora lo que ya dominas: «Conocimiento arcano» necesita competencia antes que pericia.',
    );
    expect(say('feat-list-missing', 'magic-initiate')).toBe(
      'La dote «Iniciado en la magia» no sabe de qué lista de conjuros tomar los suyos: elige una lista.',
    );
  });
});

describe('where a problem is put right', () => {
  const human = [
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-background', backgroundId: 'soldier' },
    { type: 'select-species', speciesId: 'human' },
    { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
  ] as const;

  test('the feat that asks for proficiencies sends to the proficiencies step', () => {
    const state = play(human);
    const issue = validateDraft(state.draft, profile).find(
      ({ code, subject }) => code === 'feat-choice-count-mismatch' && subject === 'proficiencies',
    );
    expect(issue).toBeDefined();
    const steps = stepsFor(state.draft, profile);
    expect(stepOfIssue(issue as WizardIssue, steps)).toBe('proficiencies');
  });

  test('the spells of a feat send to the spells step, and one that is missing falls back', () => {
    const issue = {
      code: 'feat-choice-count-mismatch',
      subject: 'cantrips',
      severity: 'error',
    } as const;
    expect(stepOfIssue(issue, ['class', 'spells', 'identity'])).toBe('spells');
    expect(stepOfIssue(issue, ['class', 'proficiencies', 'identity'])).toBe('proficiencies');
  });
});

describe('problems located by the draft', () => {
  const base = [
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-background', backgroundId: 'soldier' },
    { type: 'select-species', speciesId: 'human' },
  ] as const;
  const found = (
    actions: readonly (typeof base)[number][] | Parameters<typeof play>[0],
    code: string,
  ) => validateDraft(play(actions).draft, profile).filter((issue) => issue.code === code);

  test('the package that is missing is named by who offers it', () => {
    const subjectsOfMissing = (actions: Parameters<typeof play>[0]) =>
      found(actions, 'equipment-package-unknown').map(({ subject }) => subject);
    expect(subjectsOfMissing(base)).toEqual(['class', 'background']);
    expect(subjectsOfMissing([...base, { type: 'set-package', which: 'class', id: 'a' }])).toEqual([
      'background',
    ]);
    expect(
      subjectsOfMissing([...base, { type: 'set-package', which: 'background', id: 'a' }]),
    ).toEqual(['class']);
  });

  test('a skill that only the species repeats is put right where the species picks it', () => {
    const species = [
      ...base,
      { type: 'set-species-choice', choiceId: 'skillful', optionId: 'athletics' },
    ] as const;
    expect(found(species, 'skill-redundant')).toEqual([
      { code: 'skill-redundant', subject: 'athletics', severity: 'warning', step: 'origin' },
    ]);
    const both = [...species, { type: 'toggle', field: 'skillIds', id: 'athletics' }] as const;
    expect(found(both, 'skill-redundant').map(({ step }) => step)).toEqual([undefined, undefined]);
    const classOnly = [...base, { type: 'toggle', field: 'skillIds', id: 'athletics' }] as const;
    expect(found(classOnly, 'skill-redundant')).toEqual([
      { code: 'skill-redundant', subject: 'athletics', severity: 'warning' },
    ]);
  });

  test('an issue that names its step goes there, and one that does not goes where its code says', () => {
    const steps = ['class', 'origin', 'proficiencies', 'identity'] as const;
    const redundant = { code: 'skill-redundant', subject: 'athletics' } as const;
    expect(stepOfIssue({ ...redundant, step: 'origin' }, steps)).toBe('origin');
    expect(stepOfIssue(redundant, steps)).toBe('proficiencies');
  });
});

describe('cantrips taken twice', () => {
  const wizard = [
    { type: 'select-class', classId: 'wizard' },
    { type: 'select-background', backgroundId: 'sage' },
    { type: 'use-suggested-scores' },
  ] as const;
  const warnings = (actions: Parameters<typeof play>[0]) =>
    validateDraft(play(actions).draft, profile).filter(({ code }) => code === 'cantrip-redundant');
  const redundant = (subject: string) => ({
    code: 'cantrip-redundant',
    subject,
    severity: 'warning',
  });

  test('the one the lineage gives, taken again by the class', () => {
    expect(
      warnings([
        ...wizard,
        { type: 'select-species', speciesId: 'elf' },
        {
          type: 'set-species-choice',
          choiceId: 'elven-lineage',
          optionId: 'elven-lineage-high-elf',
        },
        { type: 'toggle-spell', list: 'cantripIds', id: 'prestidigitation' },
        { type: 'toggle-spell', list: 'cantripIds', id: 'light' },
      ]),
    ).toEqual([redundant('prestidigitation')]);
  });

  test('one cantrip of the class and of Magic Initiate is one warning', () => {
    expect(
      warnings([
        ...wizard,
        { type: 'select-species', speciesId: 'dwarf' },
        { type: 'toggle-spell', list: 'cantripIds', id: 'light' },
        { type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'light' },
        { type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'mage-hand' },
      ]),
    ).toEqual([redundant('light')]);
  });

  test('the lineage, the class and the feat each repeat it once', () => {
    expect(
      warnings([
        ...wizard,
        { type: 'select-species', speciesId: 'elf' },
        {
          type: 'set-species-choice',
          choiceId: 'elven-lineage',
          optionId: 'elven-lineage-high-elf',
        },
        { type: 'toggle-spell', list: 'cantripIds', id: 'prestidigitation' },
        {
          type: 'toggle-feat-pick',
          source: 'background',
          field: 'cantripIds',
          id: 'prestidigitation',
        },
      ]),
    ).toEqual([redundant('prestidigitation'), redundant('prestidigitation')]);
  });
});
