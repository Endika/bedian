import { describe, expect, test } from 'vitest';
import { catalog } from '../../../../src/content/catalog';
import { loadMonsterIndex } from '../../../../src/content/srd-5.2';
import type { Dossier, DossierEncounter } from '../../../../src/domain/campaign/dossier/Dossier';
import { linkLegacyDossier } from '../../../../src/domain/campaign/dossier/linkLegacyDossier';
import {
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
  ])('is linked by %s', (_, where) => {
    const result = link(withEncounters(encounter({ where })));
    expect(result.dossier.encounters[0]!.placeId).toBe(id(2));
    expect(result.linked).toEqual(['encounters[0].placeId']);
    expect(result.tooBig).toBe(false);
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

  test('is never replaced', () => {
    const kept = encounter({ where: 'El pozo', placeId: id(11) });
    const dossier = makeDossier({
      places: [...makeDossier().places, { ...makeDossier().places[0]!, id: id(11), name: 'Otro' }],
      encounters: [kept],
    });
    const result = link(dossier);
    expect(result.dossier.encounters[0]!.placeId).toBe(id(11));
    expect(result.linked).toEqual([]);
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

  test('a creature named twice is listed once, with the first count', () => {
    const result = link(withEncounters(encounter({ foes: '2 × Gul; 3 × Gul' })));
    expect(result.dossier.encounters[0]!.foeList).toEqual([{ monsterId: 'ghoul', count: 2 }]);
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

  test('are never replaced', () => {
    const kept = [{ monsterId: 'skeleton', count: 9 }];
    const result = link(withEncounters(encounter({ foes: '3 × Gul', foeList: kept })));
    expect(result.dossier.encounters[0]!.foeList).toEqual(kept);
    expect(result.linked).toEqual([]);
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

  test('is left as it was when it would not fit its limit with the links', () => {
    const padded = (size: number): Dossier =>
      withEncounters(
        ...Array.from({ length: 40 }, () =>
          encounter({ where: 'El pozo', foes: '1 × Gul', notes: 'x'.repeat(size) }),
        ),
      );
    let size = 0;
    while (parseDossier(padded(size + 1)).ok) size += 1;
    const dossier = padded(size);
    expect(Buffer.byteLength(JSON.stringify(dossier))).toBeLessThanOrEqual(MAX_DOSSIER_BYTES);
    const result = link(dossier);
    expect(result).toEqual({ dossier, linked: [], tooBig: true });
  });
});

describe('the example adventures', () => {
  test('are linked as far as their texts name a place and a creature of the SRD', async () => {
    const index = await loadMonsterIndex();
    const report = catalog.map((entry) => {
      const { dossier, linked, tooBig } = linkLegacyDossier(entry.dossier, index);
      expect(tooBig).toBe(false);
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
