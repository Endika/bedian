import { describe, expect, test } from 'vitest';
import {
  DOSSIER_SECTIONS,
  DOSSIER_TEXT_BOUNDS,
  type DossierIssue,
  isDossierId,
  MAX_DOSSIER_BYTES,
  parseDossier,
} from '../../../../src/domain/campaign/dossier/parseDossier';
import { asJson, id, makeDossier } from './dossierFixtures';

const issueOf = (input: unknown): DossierIssue | null => {
  const parsed = parseDossier(input);
  return parsed.ok ? null : parsed.issue;
};

describe('parseDossier', () => {
  test('a whole dossier is kept as it is', () => {
    const dossier = makeDossier();
    expect(parseDossier(asJson(dossier))).toStrictEqual({ ok: true, dossier });
  });

  test('an empty dossier with only a title and a premise is fine', () => {
    const empty = makeDossier({
      hook: '',
      scenes: [],
      places: [],
      npcs: [],
      encounters: [],
      treasures: [],
      secrets: [],
    });
    expect(parseDossier(asJson(empty))).toStrictEqual({ ok: true, dossier: empty });
  });

  test('anything that is not an object is refused', () => {
    for (const input of [null, undefined, 'text', 4, [asJson()]]) {
      expect(issueOf(input)).toStrictEqual({ path: '', reason: 'not_an_object' });
    }
  });

  test('a text that is not a text is refused where it is', () => {
    expect(issueOf({ ...asJson(), title: 4 })).toStrictEqual({ path: 'title', reason: 'not_text' });
    expect(issueOf({ ...asJson(), premise: null })).toStrictEqual({
      path: 'premise',
      reason: 'not_text',
    });
    const missingHook = asJson();
    delete missingHook.hook;
    expect(issueOf(missingHook)).toStrictEqual({ path: 'hook', reason: 'not_text' });
  });

  test('the limits of the three texts of the dossier, counted in characters', () => {
    for (const [field, min, max] of [
      ['title', 1, 80],
      ['premise', 1, 2000],
      ['hook', 0, 600],
    ] as const) {
      expect(issueOf({ ...asJson(), [field]: 'ñ'.repeat(max) })).toBeNull();
      expect(issueOf({ ...asJson(), [field]: '😀'.repeat(max + 1) })).toStrictEqual({
        path: field,
        reason: 'too_long',
      });
      expect(issueOf({ ...asJson(), [field]: ' '.repeat(3) })).toStrictEqual(
        min === 0 ? null : { path: field, reason: 'too_short' },
      );
    }
  });

  test('the length is measured once cleaned', () => {
    const parsed = parseDossier({ ...asJson(), title: `  ${'a'.repeat(80)}\u0007 ` });
    expect(parsed.ok && parsed.dossier.title).toBe('a'.repeat(80));
  });

  test('a tab becomes a space, the other control characters go and new lines stay', () => {
    const parsed = parseDossier({
      ...asJson(),
      premise: '  Una\u0000 mina\u007f\u009f\ty\r\nuna\ncueva  ',
    });
    expect(parsed.ok && parsed.dossier.premise).toBe('Una mina y\nuna\ncueva');
  });

  test.each([
    ['a line separator', 'a\u2028b', 'ab'],
    ['a paragraph separator', 'a\u2029b', 'ab'],
    ['a left to right mark', 'a\u200eb', 'ab'],
    ['a right to left mark', 'a\u200fb', 'ab'],
    ['a bidirectional embedding', 'a\u202ab\u202e', 'ab'],
    ['a bidirectional isolate', 'a\u2066b\u2069', 'ab'],
    ['a lone high surrogate', 'a\ud800b', 'ab'],
    ['a lone low surrogate', 'a\udc00b', 'ab'],
  ])('%s goes, in a line and in a long text', (_name, dirty, clean) => {
    const parsed = parseDossier({ ...asJson(), title: dirty, premise: `${dirty}\n${dirty}` });
    expect(parsed.ok && [parsed.dossier.title, parsed.dossier.premise]).toStrictEqual([
      clean,
      `${clean}\n${clean}`,
    ]);
  });

  test('a pair of surrogates is kept', () => {
    const parsed = parseDossier({ ...asJson(), title: 'a😀b' });
    expect(parsed.ok && parsed.dossier.title).toBe('a😀b');
  });

  test('a required text made of spaces and new lines is too short, and so is one the cleaning empties', () => {
    for (const blank of ['\n', ' \n ', '\t', '\u2028', '\u0000\n\u0000']) {
      expect(issueOf({ ...asJson(), title: blank })).toStrictEqual({
        path: 'title',
        reason: 'too_short',
      });
      expect(issueOf({ ...asJson(), premise: blank })).toStrictEqual({
        path: 'premise',
        reason: 'too_short',
      });
    }
    expect(issueOf({ ...asJson(), hook: ' \n ' })).toBeNull();
  });

  test('the one-line fields refuse a new line and the others take it', () => {
    const lines = {
      title: [],
      scenes: ['title'],
      places: ['name'],
      npcs: ['name', 'role'],
      encounters: ['title', 'where'],
      treasures: ['name', 'where'],
      secrets: [],
    } as Record<string, string[]>;
    expect(issueOf({ ...asJson(), title: 'a\nb' })).toStrictEqual({
      path: 'title',
      reason: 'new_line',
    });
    for (const [name, fields] of Object.entries(lines)) {
      if (name === 'title') continue;
      const [item] = asJson()[name] as Record<string, unknown>[];
      for (const field of Object.keys(item as object).filter((key) => key !== 'id')) {
        const result = issueOf({ ...asJson(), [name]: [{ ...item, [field]: 'a\nb' }] });
        expect(result).toStrictEqual(
          fields.includes(field) ? { path: `${name}[0].${field}`, reason: 'new_line' } : null,
        );
      }
    }
    expect(issueOf({ ...asJson(), premise: 'a\nb', hook: 'a\nb' })).toBeNull();
  });

  test('every section must be a list', () => {
    for (const name of ['scenes', 'places', 'npcs', 'encounters', 'treasures', 'secrets']) {
      expect(issueOf({ ...asJson(), [name]: 'x' })).toStrictEqual({
        path: name,
        reason: 'not_a_list',
      });
      expect(issueOf({ ...asJson(), [name]: undefined })).toStrictEqual({
        path: name,
        reason: 'not_a_list',
      });
    }
  });

  test('how many items each section holds', () => {
    const limits = {
      scenes: 30,
      places: 40,
      npcs: 40,
      encounters: 40,
      treasures: 40,
      secrets: 40,
    };
    for (const [name, max] of Object.entries(limits)) {
      const [item] = asJson()[name] as Record<string, unknown>[];
      const many = (count: number) =>
        Array.from({ length: count }, (_, n) => ({ ...item, id: id(n + 1) }));
      expect(issueOf({ ...asJson(), [name]: many(max) })).toBeNull();
      expect(issueOf({ ...asJson(), [name]: many(max + 1) })).toStrictEqual({
        path: name,
        reason: 'too_many',
      });
    }
  });

  test('an item must be an object with a UUID that no other of its list has', () => {
    for (const bogus of [null, 'x', 4, []]) {
      expect(issueOf({ ...asJson(), scenes: [bogus] })).toStrictEqual({
        path: 'scenes[0]',
        reason: 'not_an_object',
      });
    }
    const [scene] = asJson().scenes as Record<string, unknown>[];
    const posing = { toString: () => id(1) };
    for (const badId of [
      undefined,
      4,
      posing,
      '',
      'x',
      id(1).toUpperCase(),
      `${id(1)}0`,
      `0${id(1)}`,
    ]) {
      expect(issueOf({ ...asJson(), scenes: [{ ...scene, id: badId }] })).toStrictEqual({
        path: 'scenes[0].id',
        reason: 'bad_id',
      });
    }
    expect(
      issueOf({ ...asJson(), scenes: [scene, { ...scene, id: id(9) }, { ...scene }] }),
    ).toStrictEqual({ path: 'scenes[2].id', reason: 'repeated_id' });
  });

  test('the same id may appear in two different sections', () => {
    const json = asJson();
    const [scene] = json.scenes as Record<string, unknown>[];
    const [place] = json.places as Record<string, unknown>[];
    expect(issueOf({ ...json, places: [{ ...place, id: scene?.id }] })).toBeNull();
  });

  test('the limits of every field of every section', () => {
    const fields = {
      scenes: { title: [1, 80], summary: [0, 1000] },
      places: { name: [1, 80], description: [0, 1000], secret: [0, 1000] },
      npcs: {
        name: [1, 80],
        role: [0, 160],
        personality: [0, 1000],
        goal: [0, 1000],
        secret: [0, 1000],
      },
      encounters: { title: [1, 80], where: [0, 160], foes: [0, 1000], notes: [0, 1000] },
      treasures: { name: [1, 80], where: [0, 160], notes: [0, 1000] },
      secrets: { text: [1, 1000], revealWhen: [0, 1000] },
    } as const;
    for (const [name, byField] of Object.entries(fields)) {
      const [item] = asJson()[name] as Record<string, unknown>[];
      for (const [field, [min, max]] of Object.entries(byField) as [string, [number, number]][]) {
        const at = `${name}[0].${field}`;
        const withField = (value: unknown) => ({
          ...asJson(),
          [name]: [{ ...item, [field]: value }],
        });
        expect(issueOf(withField('a'.repeat(max)))).toBeNull();
        expect(issueOf(withField('a'.repeat(max + 1)))).toStrictEqual({
          path: at,
          reason: 'too_long',
        });
        expect(issueOf(withField('  '))).toStrictEqual(
          min === 0 ? null : { path: at, reason: 'too_short' },
        );
        expect(issueOf(withField(7))).toStrictEqual({ path: at, reason: 'not_text' });
        expect(issueOf(withField(undefined))).toStrictEqual({ path: at, reason: 'not_text' });
      }
    }
  });

  test('items are cleaned and unknown fields are left out', () => {
    const [scene] = asJson().scenes as Record<string, unknown>[];
    const parsed = parseDossier({
      ...asJson(),
      extra: 'x',
      scenes: [{ ...scene, title: ' La\u0000 entrada ', extra: 'y' }],
    });
    expect(parsed.ok && parsed.dossier.scenes).toStrictEqual([
      { id: id(1), title: 'La entrada', summary: 'Un portón podrido.' },
    ]);
    expect(parsed.ok && Object.keys(parsed.dossier)).toStrictEqual([
      'title',
      'premise',
      'hook',
      'scenes',
      'places',
      'npcs',
      'encounters',
      'treasures',
      'secrets',
    ]);
  });

  test('the whole is at most 24 KB of JSON, counted in bytes', () => {
    expect(MAX_DOSSIER_BYTES).toBe(24_576);
    const [secret] = asJson().secrets as Record<string, unknown>[];
    const base = asJson(
      makeDossier({ npcs: [], places: [], scenes: [], encounters: [], treasures: [] }),
    );
    // Twenty secrets of 1 000 two-byte characters; each `a` put in place of an `ñ` takes a byte off.
    const withAscii = (count: number) => ({
      ...base,
      secrets: Array.from({ length: 20 }, (_, n) => {
        const ascii = Math.min(1000, Math.max(0, count - n * 1000));
        return {
          ...secret,
          id: id(n + 1),
          revealWhen: 'a'.repeat(ascii) + 'ñ'.repeat(1000 - ascii),
        };
      }),
    });
    const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
    const exact = size(withAscii(0)) - MAX_DOSSIER_BYTES;
    expect(exact).toBeGreaterThan(0);
    expect(exact).toBeLessThanOrEqual(20_000);
    expect(size(withAscii(exact))).toBe(MAX_DOSSIER_BYTES);
    expect(issueOf(withAscii(exact))).toBeNull();
    expect(issueOf(withAscii(exact - 1))).toStrictEqual({ path: '', reason: 'too_big' });
  });
});

describe('what a writer needs to know', () => {
  test('the limits of the texts of the dossier', () => {
    expect(DOSSIER_TEXT_BOUNDS).toStrictEqual({
      title: { max: 80, required: true, line: true },
      premise: { max: 2000, required: true, line: false },
      hook: { max: 600, required: false, line: false },
    });
  });

  test('the limits of every section', () => {
    const name = { max: 80, required: true, line: true };
    const short = { max: 160, required: false, line: true };
    const long = { max: 1000, required: false, line: false };
    expect(DOSSIER_SECTIONS).toStrictEqual({
      scenes: { max: 30, fields: { title: name, summary: long } },
      places: { max: 40, fields: { name, description: long, secret: long } },
      npcs: {
        max: 40,
        fields: { name, role: short, personality: long, goal: long, secret: long },
      },
      encounters: { max: 40, fields: { title: name, where: short, foes: long, notes: long } },
      treasures: { max: 40, fields: { name, where: short, notes: long } },
      secrets: {
        max: 40,
        fields: { text: { max: 1000, required: true, line: false }, revealWhen: long },
      },
    });
  });

  test('an id is a lowercase UUID', () => {
    expect(isDossierId(id(1))).toBe(true);
    expect(isDossierId(id(1).toUpperCase())).toBe(false);
    expect(isDossierId(`${id(1)}0`)).toBe(false);
    expect(isDossierId(`x${id(1)}`)).toBe(false);
    expect(isDossierId('s1')).toBe(false);
    expect(isDossierId(5)).toBe(false);
    expect(isDossierId(undefined)).toBe(false);
  });
});
