import { describe, expect, test } from 'vitest';
import {
  compactDossier,
  DOSSIER_SECTIONS,
  DOSSIER_TEXT_BOUNDS,
  type DossierIssue,
  dropDanglingLinks,
  isDossierId,
  MAX_DOSSIER_BYTES,
  MAX_LINKED,
  parseDossier,
  parseUnfinishedDossier,
} from '../../../../src/domain/campaign/dossier/parseDossier';
import { asJson, id, makeDossier, makeLinkedDossier } from './dossierFixtures';

const issueOf = (input: unknown): DossierIssue | null => {
  const parsed = parseDossier(input);
  return parsed.ok ? null : parsed.issue;
};

const LINK_KEYS = ['placeIds', 'npcIds', 'treasureIds', 'mapId', 'placeId', 'foeList'];
const oldShape = (items: unknown) =>
  (items as Record<string, unknown>[]).map((item) =>
    Object.fromEntries(Object.entries(item).filter(([key]) => !LINK_KEYS.includes(key))),
  );

describe('parseDossier', () => {
  test('a whole dossier is kept as it is', () => {
    const dossier = makeDossier();
    expect(parseDossier(asJson(dossier))).toStrictEqual({ ok: true, dossier, cleaned: [] });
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
    expect(parseDossier(asJson(empty))).toStrictEqual({ ok: true, dossier: empty, cleaned: [] });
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
      const texts = Object.keys(DOSSIER_SECTIONS[name as keyof typeof DOSSIER_SECTIONS].fields);
      for (const field of texts) {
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
      encounters: { title: [1, 80], foes: [0, 1000], notes: [0, 1200] },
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

  describe('the place an old encounter had in a text of its own', () => {
    const old = (fields: Record<string, unknown>) => {
      const [encounter] = asJson().encounters as Record<string, unknown>[];
      return { ...asJson(), encounters: [{ ...encounter, ...fields }] };
    };
    const notesOf = (fields: Record<string, unknown>) => {
      const parsed = parseDossier(old(fields));
      return parsed.ok ? parsed.dossier.encounters[0]!.notes : parsed.issue;
    };

    test('goes to the end of its notes', () => {
      expect(notesOf({ where: 'Al fondo', notes: 'Huyen.' })).toBe('Huyen.\nLugar: Al fondo');
    });

    test('is all of the notes when they were empty', () => {
      expect(notesOf({ where: 'Al fondo', notes: ' \n' })).toBe('Lugar: Al fondo');
    });

    test.each([['  '], [7], [undefined]])('leaves the notes alone when it is %j', (where) => {
      expect(notesOf({ where, notes: 'Huyen.' })).toBe('Huyen.');
    });

    test('does not hide notes that are not text', () => {
      expect(notesOf({ where: 'Al fondo', notes: 7 })).toStrictEqual({
        path: 'encounters[0].notes',
        reason: 'not_text',
      });
    });

    test('is never cut nor refused, with both texts as long as they could be', () => {
      const notes = notesOf({ where: 'w'.repeat(160), notes: 'n'.repeat(1000) });
      expect(notes).toBe(`${'n'.repeat(1000)}\nLugar: ${'w'.repeat(160)}`);
    });

    test('is gone from the encounter, so reading it again adds nothing', () => {
      const parsed = parseDossier(old({ where: 'Al fondo' }));
      const dossier = parsed.ok ? parsed.dossier : null;
      expect(dossier!.encounters[0]).not.toHaveProperty('where');
      expect(parseDossier(dossier)).toMatchObject({ ok: true, dossier });
    });

    test('is still a field of a treasure', () => {
      const parsed = parseDossier(asJson());
      expect(parsed.ok && parsed.dossier.treasures[0]).toMatchObject({
        where: 'Bajo el altar',
        notes: 'Brilla.',
      });
    });
  });

  test('items are cleaned and unknown fields are left out', () => {
    const [scene] = asJson().scenes as Record<string, unknown>[];
    const parsed = parseDossier({
      ...asJson(),
      extra: 'x',
      scenes: [{ ...scene, title: ' La\u0000 entrada ', extra: 'y' }],
    });
    expect(parsed.ok && parsed.dossier.scenes).toStrictEqual([
      {
        id: id(1),
        title: 'La entrada',
        summary: 'Un portón podrido.',
        placeIds: [],
        npcIds: [],
        treasureIds: [],
      },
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

  describe('a dossier written before the links existed', () => {
    const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
    const [secret] = asJson().secrets as Record<string, unknown>[];
    const withAscii = (count: number) => {
      const json = asJson();
      return {
        ...json,
        scenes: oldShape(json.scenes),
        places: oldShape(json.places),
        encounters: oldShape(json.encounters),
        secrets: Array.from({ length: 20 }, (_, n) => {
          const ascii = Math.min(1000, Math.max(0, count - n * 1000));
          return {
            ...secret,
            id: id(n + 1),
            revealWhen: 'a'.repeat(ascii) + 'ñ'.repeat(1000 - ascii),
          };
        }),
      };
    };
    const exact = size(withAscii(0)) - MAX_DOSSIER_BYTES;

    test('measures what it did, so one that fits to the byte still fits and one more byte does not', () => {
      expect(size(withAscii(exact))).toBe(MAX_DOSSIER_BYTES);
      expect(issueOf(withAscii(exact))).toBeNull();
      expect(issueOf(withAscii(exact - 1))).toStrictEqual({ path: '', reason: 'too_big' });
    });

    test('is stored as the same bytes it came in', () => {
      const parsed = parseDossier(withAscii(exact));
      expect(parsed.ok && JSON.stringify(compactDossier(parsed.dossier))).toBe(
        JSON.stringify(withAscii(exact)),
      );
    });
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
      encounters: {
        max: 40,
        fields: {
          title: name,
          foes: long,
          notes: { max: 1200, required: false, line: false },
        },
      },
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

describe('the links of the dossier', () => {
  const PLACE = id(2);
  const link = (mapId: unknown, placeId: unknown, foeList: unknown, placeIds: unknown) => {
    const json = asJson();
    return {
      ...json,
      places: [{ ...(json.places as object[])[0], mapId }],
      encounters: [{ ...(json.encounters as object[])[0], placeId, foeList }],
      scenes: [{ ...(json.scenes as object[])[0], placeIds }],
    };
  };
  const withFoes = (foeList: unknown) => link(null, null, foeList, []);
  const withPlaceIds = (placeIds: unknown, count = 12) => {
    const json = link(null, null, [], placeIds);
    const places = Array.from({ length: count }, (_, n) => ({
      ...(json.places[0] as object),
      id: id(100 + n),
    }));
    return { ...json, places };
  };
  const without = (field: string) => (items: unknown) =>
    (items as Record<string, unknown>[]).map(({ [field]: _gone, ...rest }) => rest);

  test('a dossier without links reads as one with none', () => {
    const json = asJson();
    const old = {
      ...json,
      scenes: without('placeIds')(json.scenes),
      places: without('mapId')(json.places),
      encounters: without('foeList')(without('placeId')(json.encounters)),
    };
    expect(parseDossier(old)).toStrictEqual({ ok: true, dossier: makeDossier(), cleaned: [] });
  });

  test('the links are kept, and a null link is none', () => {
    const foeList = [{ monsterId: 'giant-rat', count: 3 }];
    const parsed = parseDossier(link(id(90), PLACE, foeList, [PLACE]));
    expect(parsed.ok && parsed.dossier.places[0]!.mapId).toBe(id(90));
    expect(parsed.ok && parsed.dossier.encounters[0]!.placeId).toBe(PLACE);
    expect(parsed.ok && parsed.dossier.encounters[0]!.foeList).toStrictEqual(foeList);
    expect(parsed.ok && parsed.dossier.scenes[0]!.placeIds).toStrictEqual([PLACE]);
    expect(parsed.ok && parsed.cleaned).toStrictEqual([]);
    const none = parseDossier(link(null, null, [], []));
    expect(none.ok && none.dossier.places[0]!.mapId).toBeNull();
    expect(none.ok && none.dossier.encounters[0]!.placeId).toBeNull();
  });

  test('a link to a place or a map is a lowercase UUID or nothing', () => {
    for (const bad of [7, 'x', id(90).toUpperCase(), '', {}, false]) {
      expect(issueOf(link(bad, null, [], []))).toStrictEqual({
        path: 'places[0].mapId',
        reason: 'bad_id',
      });
      expect(issueOf(link(null, bad, [], []))).toStrictEqual({
        path: 'encounters[0].placeId',
        reason: 'bad_id',
      });
    }
  });

  test('the places of a scene are a list of UUIDs without repeats, of up to 12', () => {
    expect(issueOf(withPlaceIds('x'))).toStrictEqual({
      path: 'scenes[0].placeIds',
      reason: 'not_a_list',
    });
    expect(issueOf(withPlaceIds(null))).toStrictEqual({
      path: 'scenes[0].placeIds',
      reason: 'not_a_list',
    });
    expect(issueOf(withPlaceIds([id(100), 'x']))).toStrictEqual({
      path: 'scenes[0].placeIds[1]',
      reason: 'bad_id',
    });
    expect(issueOf(withPlaceIds([id(100), id(101), id(100)]))).toStrictEqual({
      path: 'scenes[0].placeIds[2]',
      reason: 'repeated_id',
    });
    const ids = Array.from({ length: MAX_LINKED + 1 }, (_, n) => id(100 + n));
    expect(MAX_LINKED).toBe(12);
    expect(issueOf(withPlaceIds(ids.slice(0, 12), 13))).toBeNull();
    expect(issueOf(withPlaceIds(ids, 13))).toStrictEqual({
      path: 'scenes[0].placeIds',
      reason: 'too_many',
    });
  });

  test('the creatures of an encounter are a list of up to 12', () => {
    const foes = (n: number) =>
      Array.from({ length: n }, (_, k) => ({ monsterId: `rat-${k}`, count: 1 }));
    expect(issueOf(withFoes('x'))).toStrictEqual({
      path: 'encounters[0].foeList',
      reason: 'not_a_list',
    });
    expect(issueOf(withFoes(null))).toStrictEqual({
      path: 'encounters[0].foeList',
      reason: 'not_a_list',
    });
    expect(issueOf(withFoes(foes(12)))).toBeNull();
    expect(issueOf(withFoes(foes(13)))).toStrictEqual({
      path: 'encounters[0].foeList',
      reason: 'too_many',
    });
    expect(issueOf(withFoes([null]))).toStrictEqual({
      path: 'encounters[0].foeList[0]',
      reason: 'not_an_object',
    });
    expect(issueOf(withFoes([[]]))).toStrictEqual({
      path: 'encounters[0].foeList[0]',
      reason: 'not_an_object',
    });
  });

  test('a creature is a lowercase slug of up to 64 characters, once in the list', () => {
    const at = (monsterId: unknown) => issueOf(withFoes([{ monsterId, count: 1 }]));
    for (const ok of ['a', 'giant-rat', 'a1-b2-c3', '0', 'a'.repeat(64)]) {
      expect(at(ok)).toBeNull();
    }
    for (const bad of [
      '',
      'Rat',
      'giant_rat',
      'a--b',
      '-a',
      'a-',
      'a b',
      'a'.repeat(65),
      4,
      null,
    ]) {
      expect(at(bad)).toStrictEqual({
        path: 'encounters[0].foeList[0].monsterId',
        reason: 'bad_id',
      });
    }
    expect(
      issueOf(
        withFoes([
          { monsterId: 'rat', count: 1 },
          { monsterId: 'wolf', count: 1 },
          { monsterId: 'rat', count: 2 },
        ]),
      ),
    ).toStrictEqual({ path: 'encounters[0].foeList[2].monsterId', reason: 'repeated_id' });
  });

  test('how many of a creature is a whole number from 1 to 20', () => {
    const at = (count: unknown) => issueOf(withFoes([{ monsterId: 'rat', count }]));
    for (const ok of [1, 2, 19, 20]) expect(at(ok)).toBeNull();
    for (const bad of [0, -1, 21, 1.5, '2', null, undefined, Number.NaN, Infinity]) {
      expect(at(bad)).toStrictEqual({
        path: 'encounters[0].foeList[0].count',
        reason: 'bad_count',
      });
    }
  });

  test('a creature keeps only its id and its count', () => {
    const parsed = parseDossier(withFoes([{ monsterId: 'rat', count: 2, extra: 'x' }]));
    expect(parsed.ok && parsed.dossier.encounters[0]!.foeList).toStrictEqual([
      { monsterId: 'rat', count: 2 },
    ]);
  });

  test('a link to a place that is not in the dossier is dropped and reported, not refused', () => {
    const gone = id(91);
    const json = link(null, gone, [], [PLACE, gone, id(92)]);
    const parsed = parseDossier(json);
    expect(parsed.ok && parsed.dossier.encounters[0]!.placeId).toBeNull();
    expect(parsed.ok && parsed.dossier.scenes[0]!.placeIds).toStrictEqual([PLACE]);
    expect(parsed.ok && parsed.cleaned).toStrictEqual([
      'encounters[0].placeId',
      'scenes[0].placeIds[1]',
      'scenes[0].placeIds[2]',
    ]);
  });

  test('a scene keeps its people and its treasures, each from its own section', () => {
    const linked = makeLinkedDossier();
    expect(parseDossier(asJson(linked))).toStrictEqual({ ok: true, dossier: linked, cleaned: [] });
    const [scene] = linked.scenes;
    const crossed = {
      ...scene!,
      placeIds: scene!.npcIds,
      npcIds: scene!.treasureIds,
      treasureIds: [...scene!.treasureIds, ...scene!.placeIds],
    };
    const parsed = parseDossier(asJson({ ...linked, scenes: [crossed] }));
    expect(parsed.ok && parsed.dossier.scenes[0]).toStrictEqual({
      ...scene,
      placeIds: [],
      npcIds: [],
      treasureIds: scene!.treasureIds,
    });
    expect(parsed.ok && parsed.cleaned).toStrictEqual([
      'scenes[0].placeIds[0]',
      'scenes[0].npcIds[0]',
      'scenes[0].treasureIds[1]',
    ]);
  });

  test.each(['npcIds', 'treasureIds'])('the %s of a scene are a list of up to 12 ids', (field) => {
    const withIds = (value: unknown) => {
      const [scene] = asJson().scenes as object[];
      return { ...asJson(), scenes: [{ ...scene, [field]: value }] };
    };
    const ids = Array.from({ length: 13 }, (_, n) => id(100 + n));
    expect(issueOf(withIds(ids.slice(0, 12)))).toBeNull();
    expect(issueOf(withIds(ids))).toStrictEqual({ path: `scenes[0].${field}`, reason: 'too_many' });
    expect(issueOf(withIds(['x']))).toStrictEqual({
      path: `scenes[0].${field}[0]`,
      reason: 'bad_id',
    });
  });

  test('the size is measured once the dangling links are gone', () => {
    const json = asJson(
      makeDossier({ npcs: [], places: [], encounters: [], treasures: [], secrets: [] }),
    );
    const [scene] = oldShape(json.scenes);
    const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
    // 25 secrets share the filler, as one text holds at most 1 000 characters.
    const secrets = (filler: number) =>
      Array.from({ length: 25 }, (_, n) => ({
        id: id(n + 1),
        text: 'x',
        revealWhen: 'a'.repeat(Math.floor(filler / 25) + (n < filler % 25 ? 1 : 0)),
      }));
    const base = { ...json, scenes: [scene], secrets: secrets(0) };
    const room = MAX_DOSSIER_BYTES - size(base);
    const dangling = (filler: number) => ({
      ...base,
      scenes: [{ ...scene, placeIds: [id(91)] }],
      secrets: secrets(filler),
    });
    expect(size(dangling(room))).toBeGreaterThan(MAX_DOSSIER_BYTES);
    expect(issueOf(dangling(room))).toBeNull();
    const parsed = parseDossier(dangling(room));
    expect(parsed.ok && parsed.cleaned).toStrictEqual(['scenes[0].placeIds[0]']);
    expect(issueOf(dangling(room + 1))).toStrictEqual({
      path: '',
      reason: 'too_big',
    });
  });

  /** A dossier with `places` places, as many encounters (three creatures each) and `scenes` scenes of two places, every link filled in. */
  const linked = (places: number, scenes: number, text: number) => ({
    ...asJson(),
    places: Array.from({ length: places }, (_, n) => ({
      id: id(1000 + n),
      name: `Lugar ${n}`,
      description: 'd'.repeat(text),
      secret: 's'.repeat(text),
      mapId: id(2000 + n),
    })),
    encounters: Array.from({ length: places }, (_, n) => ({
      id: id(3000 + n),
      title: `Encuentro ${n}`,
      foes: '2 × Esqueleto; 1 × Gul; 3 × Zombi',
      notes: 'n'.repeat(text),
      placeId: id(1000 + n),
      foeList: ['skeleton', 'ghoul', 'zombie'].map((monsterId, k) => ({ monsterId, count: k + 1 })),
    })),
    scenes: Array.from({ length: scenes }, (_, n) => ({
      id: id(4000 + n),
      title: `Escena ${n}`,
      summary: 'x'.repeat(text),
      placeIds: [id(1000 + n), id(1001 + n)],
    })),
  });

  test('a dossier of the size of those of the catalog, every link filled in, fits', () => {
    expect(issueOf(linked(12, 10, 150))).toBeNull();
  });

  test('the most of every section, every link filled in, fits with texts of a few characters', () => {
    expect(issueOf(linked(40, 30, 5))).toBeNull();
  });
});

describe('compactDossier', () => {
  test('leaves out each link that holds nothing and keeps the ones that hold something', () => {
    const base = makeDossier();
    const place = base.places[0]!.id;
    const compact = compactDossier(
      makeDossier({
        scenes: [{ ...base.scenes[0]!, placeIds: [place] }],
        places: [{ ...base.places[0]!, mapId: null }],
        encounters: [
          { ...base.encounters[0]!, placeId: null, foeList: [{ monsterId: 'rat', count: 1 }] },
          { ...base.encounters[0]!, id: id(8), placeId: place, foeList: [] },
        ],
      }),
    );
    expect(compact.scenes).toStrictEqual([{ ...oldShape(asJson().scenes)[0], placeIds: [place] }]);
    expect(compact.places).toStrictEqual(oldShape(asJson().places));
    expect(compact.encounters).toStrictEqual([
      { ...oldShape(asJson().encounters)[0], foeList: [{ monsterId: 'rat', count: 1 }] },
      { ...oldShape(asJson().encounters)[0], id: id(8), placeId: place },
    ]);
  });

  test('keeps a text that is empty', () => {
    const compact = compactDossier(
      makeDossier({ scenes: [{ ...makeDossier().scenes[0]!, summary: '' }] }),
    );
    expect(compact.scenes).toStrictEqual([{ ...oldShape(asJson().scenes)[0], summary: '' }]);
  });
});

describe('dropDanglingLinks', () => {
  test('keeps what points at a place of the dossier and drops the rest, with where it was', () => {
    const base = makeDossier();
    const place = base.places[0]!.id;
    const gone = id(91);
    const dossier = makeDossier({
      scenes: [
        { ...base.scenes[0]!, placeIds: [gone, place] },
        { ...base.scenes[0]!, id: id(7), placeIds: [place, gone] },
      ],
      encounters: [
        { ...base.encounters[0]!, placeId: place },
        { ...base.encounters[0]!, id: id(8), placeId: gone },
      ],
    });
    const result = dropDanglingLinks(dossier);
    expect(result.cleaned).toStrictEqual([
      'encounters[1].placeId',
      'scenes[0].placeIds[0]',
      'scenes[1].placeIds[1]',
    ]);
    expect(result.dossier.scenes.map((scene) => scene.placeIds)).toStrictEqual([[place], [place]]);
    expect(result.dossier.encounters.map((encounter) => encounter.placeId)).toStrictEqual([
      place,
      null,
    ]);
    expect(result.dossier.places).toBe(dossier.places);
  });

  test('leaves a dossier with no dangling links as it is', () => {
    const dossier = makeDossier();
    expect(dropDanglingLinks(dossier)).toStrictEqual({ dossier, cleaned: [] });
  });
});

describe('parseUnfinishedDossier', () => {
  const blank = () => {
    const base = makeDossier();
    return {
      ...base,
      title: '',
      premise: ' ',
      npcs: [{ ...base.npcs[0]!, name: '' }],
      secrets: [{ ...base.secrets[0]!, text: '' }],
    };
  };

  test('reads one whose needed texts are blank, which parseDossier refuses', () => {
    expect(issueOf(blank())).toEqual({ path: 'title', reason: 'too_short' });
    expect(parseUnfinishedDossier(blank())).toEqual({
      ok: true,
      dossier: { ...blank(), premise: '' },
      cleaned: [],
    });
  });

  test('holds the texts to their other limits', () => {
    const issue = (over: object) => {
      const parsed = parseUnfinishedDossier({ ...blank(), ...over });
      return parsed.ok ? null : parsed.issue;
    };
    expect(issue({ title: 'a'.repeat(81) })).toEqual({ path: 'title', reason: 'too_long' });
    expect(issue({ title: 'a\nb' })).toEqual({ path: 'title', reason: 'new_line' });
  });
});
