import { describe, expect, test } from 'vitest';
import { catalog } from '../../../../src/content/catalog';
import { loadMonsterIndex } from '../../../../src/content/srd-5.2';
import type { Dossier, DossierEncounter } from '../../../../src/domain/campaign/dossier/Dossier';
import { linkLegacyDossier } from '../../../../src/domain/campaign/dossier/linkLegacyDossier';
import {
  compactDossier,
  MAX_DOSSIER_BYTES,
  parseDossier,
} from '../../../../src/domain/campaign/dossier/parseDossier';
import { id, makeDossier } from './dossierFixtures';

const creatures = [
  { id: 'giant-rat', name: 'Rata gigante' },
  { id: 'skeleton', name: 'Esqueleto' },
  { id: 'ghoul', name: 'Gul' },
];

const encounter = (patch: Partial<DossierEncounter>): DossierEncounter => ({
  ...makeDossier().encounters[0]!,
  where: '',
  foes: '',
  ...patch,
});

const withEncounters = (...encounters: DossierEncounter[]): Dossier => makeDossier({ encounters });

const link = (dossier: Dossier) => linkLegacyDossier(dossier, creatures);
const first = (dossier: Dossier) => link(dossier).dossier.encounters[0]!;

describe('the place of an encounter', () => {
  test.each([
    ['the same name', 'El pozo'],
    ['another case', 'EL POZO'],
    ['accents and punctuation around', '  «El pozo». '],
    ['no article', 'pozo'],
    ['another article', 'Un pozo'],
    ['a separator run inside', 'El  -  pozo'],
    ['accents of the text', 'EL PÓZO'],
    ['the article los', 'Los pozo'],
    ['the article la', 'La pozo'],
    ['the article las', 'Las pozo'],
    ['the article una', 'Una pozo'],
  ])('is linked by %s', (_, where) => {
    const result = link(withEncounters(encounter({ where })));
    expect(result.dossier.encounters[0]!.placeId).toBe(id(2));
    expect(result.linked).toEqual(['encounters[0].placeId']);
    expect(result.skipped).toBeNull();
  });

  test.each([
    ['more words', 'El pozo y la escalera'],
    ['a part of the name', 'poz'],
    ['another place', 'El pantano'],
    ['nothing', ''],
    ['only punctuation', '¿?'],
  ])('is not linked with %s', (_, where) => {
    expect(first(withEncounters(encounter({ where }))).placeId).toBeNull();
  });

  test('is not linked when two places have that name', () => {
    const dossier = makeDossier({
      places: [
        { ...makeDossier().places[0]!, id: id(10), name: 'El pozo' },
        { ...makeDossier().places[0]!, id: id(11), name: 'Pozo' },
      ],
      encounters: [encounter({ where: 'el pozo' })],
    });
    expect(first(dossier).placeId).toBeNull();
  });

  test('is not linked to a place whose name says nothing', () => {
    const dossier = makeDossier({
      places: [{ ...makeDossier().places[0]!, name: '...' }],
      encounters: [encounter({ where: '!!' })],
    });
    expect(first(dossier).placeId).toBeNull();
  });

  test('is linked whatever the accents of the place', () => {
    const dossier = makeDossier({
      places: [{ ...makeDossier().places[0]!, name: 'La cámara' }],
      encounters: [encounter({ where: 'La camara' })],
    });
    expect(first(dossier).placeId).toBe(id(2));
  });

  test('is linked with a dash or a run of spaces inside the name', () => {
    expect(first(withEncounters(encounter({ where: 'El - pozo' }))).placeId).toBe(id(2));
    expect(first(withEncounters(encounter({ where: 'El  pozo' }))).placeId).toBe(id(2));
  });
});

describe('the creatures of an encounter', () => {
  test('are linked by their name, in a count', () => {
    const result = link(withEncounters(encounter({ foes: '3 × Rata gigante; 1 × Gul' })));
    expect(result.dossier.encounters[0]!.foeList).toEqual([
      { monsterId: 'giant-rat', count: 3 },
      { monsterId: 'ghoul', count: 1 },
    ]);
    expect(result.linked).toEqual(['encounters[0].foeList']);
  });

  test('are matched whatever the case and the accents', () => {
    expect(first(withEncounters(encounter({ foes: '2 × RATA gigante' }))).foeList).toEqual([
      { monsterId: 'giant-rat', count: 2 },
    ]);
  });

  test('that match are linked and the ones that do not stay in the text only', () => {
    const result = link(withEncounters(encounter({ foes: '2 × Dragón; 1 × Esqueleto; ratas' })));
    expect(result.dossier.encounters[0]!.foeList).toEqual([{ monsterId: 'skeleton', count: 1 }]);
    expect(result.dossier.encounters[0]!.foes).toBe('2 × Dragón; 1 × Esqueleto; ratas');
  });

  test('are not linked when nothing matches', () => {
    const result = link(withEncounters(encounter({ foes: '3 ratas gigantes' })));
    expect(result.dossier.encounters[0]!.foeList).toEqual([]);
    expect(result.linked).toEqual([]);
  });

  test('a count over what a list takes is left to the text', () => {
    const result = link(withEncounters(encounter({ foes: '21 × Gul; 20 × Esqueleto' })));
    expect(result.dossier.encounters[0]!.foeList).toEqual([{ monsterId: 'skeleton', count: 20 }]);
  });

  test('a creature named twice is listed once, with the sum of the counts', () => {
    const result = link(withEncounters(encounter({ foes: '2 × Gul; 1 × Esqueleto; 3 × Gul' })));
    expect(result.dossier.encounters[0]!.foeList).toEqual([
      { monsterId: 'ghoul', count: 5 },
      { monsterId: 'skeleton', count: 1 },
    ]);
  });

  test('a creature whose counts add up to more than a list takes is left to the text', () => {
    const result = link(withEncounters(encounter({ foes: '11 × Gul; 10 × Gul; 20 × Esqueleto' })));
    expect(result.dossier.encounters[0]!.foeList).toEqual([{ monsterId: 'skeleton', count: 20 }]);
  });

  test('a creature is matched whatever the accents of its name', () => {
    const gargoyle = [{ id: 'gargoyle', name: 'Gárgola' }];
    const result = linkLegacyDossier(withEncounters(encounter({ foes: '1 × Gargola' })), gargoyle);
    expect(result.dossier.encounters[0]!.foeList).toEqual([{ monsterId: 'gargoyle', count: 1 }]);
  });

  test('a creature is matched with the accents of the text only', () => {
    const result = link(withEncounters(encounter({ foes: '1 × Gül' })));
    expect(result.dossier.encounters[0]!.foeList).toEqual([{ monsterId: 'ghoul', count: 1 }]);
  });

  test('a name that two creatures share is not linked', () => {
    const twins = [
      { id: 'a', name: 'Gul' },
      { id: 'b', name: 'gul' },
    ];
    const result = linkLegacyDossier(withEncounters(encounter({ foes: '1 × Gul' })), twins);
    expect(result.dossier.encounters[0]!.foeList).toEqual([]);
  });

  test('a creature without a name is never matched', () => {
    const nameless = [{ id: 'a', name: '' }];
    const result = linkLegacyDossier(withEncounters(encounter({ foes: '1 × ?' })), nameless);
    expect(result.dossier.encounters[0]!.foeList).toEqual([]);
  });

  test('stop at the most a list takes', () => {
    const many = Array.from({ length: 13 }, (_, n) => ({ id: `monster-${n}`, name: `Bicho ${n}` }));
    const foes = many.map((creature) => `1 × ${creature.name}`).join('; ');
    const result = linkLegacyDossier(withEncounters(encounter({ foes })), many);
    expect(result.dossier.encounters[0]!.foeList).toHaveLength(12);
  });
});

describe('the rest of the dossier', () => {
  test('keeps every text and the links of the scenes', () => {
    const dossier = withEncounters(
      encounter({ where: 'El pozo', foes: '3 × Gul', notes: 'Huyen.' }),
    );
    const { dossier: linked } = link(dossier);
    expect(linked).toEqual({
      ...dossier,
      encounters: [
        { ...dossier.encounters[0], placeId: id(2), foeList: [{ monsterId: 'ghoul', count: 3 }] },
      ],
    });
  });

  test('names the encounter of each link', () => {
    const result = link(
      withEncounters(encounter({}), encounter({ id: id(20), where: 'El pozo', foes: '1 × Gul' })),
    );
    expect(result.linked).toEqual(['encounters[1].placeId', 'encounters[1].foeList']);
  });

  test('is linked once, however many times it is linked', () => {
    const once = link(withEncounters(encounter({ where: 'El pozo', foes: '3 × Gul' })));
    const twice = link(once.dossier);
    expect(twice.dossier).toEqual(once.dossier);
    expect(twice.linked).toEqual([]);
  });

  test.each([
    [
      'a place of a scene',
      {
        scenes: [
          makeDossier().scenes[0]!,
          { ...makeDossier().scenes[0]!, id: id(91), placeIds: [id(2)] },
        ],
      },
    ],
    [
      'the map of a place',
      {
        places: [
          ...makeDossier().places,
          { ...makeDossier().places[0]!, id: id(92), name: 'La torre', mapId: id(90) },
        ],
      },
    ],
  ])('is left as it was when it has a link: %s', (_, patch) => {
    const dossier = makeDossier({
      ...patch,
      encounters: [encounter({ where: 'El pozo', foes: '3 × Gul' })],
    });
    expect(link(dossier)).toEqual({ dossier, linked: [], skipped: null });
  });

  test.each([
    ['the place of an encounter', { placeId: id(2) }],
    ['the creatures of an encounter', { foeList: [{ monsterId: 'skeleton', count: 9 }] }],
  ])('is left as it was when it has a link: %s', (_, patch) => {
    const dossier = withEncounters(
      encounter({ where: 'El pozo', foes: '3 × Gul' }),
      encounter({ id: id(20), where: 'El pozo', foes: '3 × Gul', ...patch }),
    );
    expect(link(dossier)).toEqual({ dossier, linked: [], skipped: null });
  });

  test('is left as it was, and said to be invalid, when it cannot be read', () => {
    const dossier = withEncounters(
      encounter({ where: 'El pozo' }),
      encounter({ where: 'El pozo' }),
    );
    expect(link(dossier)).toEqual({ dossier, linked: [], skipped: 'invalid' });
  });

  test('is left as it was when it would not fit its limit with the links', () => {
    const padded = (size: number): Dossier =>
      withEncounters(
        ...Array.from({ length: 40 }, (_, n) =>
          encounter({
            id: id(100 + n),
            where: 'El pozo',
            foes: '1 × Gul',
            notes: 'x'.repeat(size),
          }),
        ),
      );
    let size = 0;
    while (parseDossier(padded(size + 1)).ok) size += 1;
    const dossier = padded(size);
    expect(Buffer.byteLength(JSON.stringify(compactDossier(dossier)))).toBeLessThanOrEqual(
      MAX_DOSSIER_BYTES,
    );
    const result = link(dossier);
    expect(result).toEqual({ dossier, linked: [], skipped: 'too_big' });
  });
});

describe('the example adventures', () => {
  test('are linked as far as their texts name a place and a creature of the SRD', async () => {
    const index = await loadMonsterIndex();
    const report = catalog.map((entry) => {
      const { dossier, linked, skipped } = linkLegacyDossier(entry.dossier, index);
      expect(skipped).toBeNull();
      expect(parseDossier(dossier).ok).toBe(true);
      return {
        slug: entry.slug,
        places: dossier.encounters.filter((item) => item.placeId !== null).length,
        foes: dossier.encounters.filter((item) => item.foeList.length > 0).length,
        encounters: dossier.encounters.length,
        linked: linked.length,
      };
    });
    expect(report).toEqual([
      { slug: 'la-cripta-de-arnel', encounters: 4, places: 3, foes: 4, linked: 7 },
      { slug: 'el-pantano-de-las-luces', encounters: 4, places: 0, foes: 4, linked: 4 },
      { slug: 'la-torre-del-relojero', encounters: 4, places: 2, foes: 4, linked: 6 },
    ]);
  });
});
