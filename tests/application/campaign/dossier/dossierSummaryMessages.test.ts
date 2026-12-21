import { describe, expect, test } from 'vitest';
import { emptyDossier } from '../../../../src/application/campaign/dossier/dossierEditor';
import {
  type DossierPending,
  dossierStatus,
} from '../../../../src/application/campaign/dossier/dossierStatus';
import {
  generalBadge,
  generalSummary,
  hasPending,
  nextPending,
  pendingKey,
  type SomePending,
  sectionSummary,
  stateBadge,
  totalsMessage,
} from '../../../../src/application/campaign/dossier/dossierSummaryMessages';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { makeDossier, makeLinkedDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const FEMALE = { noun: 'escena', plural: 'escenas', article: 'la' } as const;
const MALE = { noun: 'lugar', plural: 'lugares', article: 'el' } as const;
const ENCOUNTER = { noun: 'encuentro', plural: 'encuentros', article: 'el' } as const;
const PNJ = { noun: 'PNJ', plural: 'PNJ', article: 'el' } as const;

const scenes = (d: Dossier) => dossierStatus(d).sections.scenes;
const places = (d: Dossier) => dossierStatus(d).sections.places;

describe('stateBadge', () => {
  test('puts an icon and words on every state, with the right number', () => {
    const none = { problems: 0, warnings: 0 };
    expect(stateBadge('complete', none)).toEqual({
      state: 'complete',
      icon: '✓',
      text: 'Completa',
    });
    expect(stateBadge('empty', none)).toEqual({ state: 'empty', icon: '○', text: 'Vacía' });
    expect(stateBadge('warnings', { problems: 0, warnings: 1 })).toMatchObject({
      icon: '▲',
      text: '1 aviso',
    });
    expect(stateBadge('warnings', { problems: 0, warnings: 3 }).text).toBe('3 avisos');
    expect(stateBadge('missing', { problems: 1, warnings: 0 })).toMatchObject({
      icon: '✕',
      text: 'Falta 1 dato',
    });
    expect(stateBadge('missing', { problems: 2, warnings: 0 }).text).toBe('Faltan 2 datos');
  });

  test('the general data is missing or complete', () => {
    expect(generalBadge(dossierStatus(emptyDossier()).general).text).toBe('Faltan 2 datos');
    expect(generalBadge(dossierStatus(makeLinkedDossier()).general).text).toBe('Completa');
  });
});

describe('summaries', () => {
  test('the general data says what is left to write', () => {
    expect(generalSummary(dossierStatus(emptyDossier()).general)).toBe('Revisa: título, premisa');
    expect(generalSummary(dossierStatus(makeLinkedDossier()).general)).toBe(
      'Título y premisa escritos',
    );
  });

  test('a text that is too long is pointed at by its name', () => {
    const long = { ...makeLinkedDossier(), hook: 'x'.repeat(601) };
    expect(generalSummary(dossierStatus(long).general)).toBe('Revisa: gancho');
  });

  test('a section without items says so', () => {
    expect(sectionSummary('scenes', scenes(emptyDossier()), FEMALE)).toBe('Aún no hay escenas');
  });

  test('counts with the singular and the plural, and the gender of «todas» and «todos»', () => {
    const linked = makeLinkedDossier();
    const two = { ...linked, scenes: [linked.scenes[0]!, { ...linked.scenes[0]!, id: 'x' }] };
    expect(sectionSummary('scenes', scenes(linked), FEMALE)).toBe('1 escena · con lugar');
    expect(sectionSummary('scenes', scenes(two), FEMALE)).toBe('2 escenas · todas con lugar');
    const twoEncounters = {
      ...linked,
      encounters: [linked.encounters[0]!, { ...linked.encounters[0]!, id: 'z' }],
    };
    expect(
      sectionSummary('encounters', dossierStatus(twoEncounters).sections.encounters, ENCOUNTER),
    ).toBe('2 encuentros · todos con lugar');
  });

  test('says how many have no place, no map or no use', () => {
    const dossier = makeDossier();
    expect(sectionSummary('scenes', scenes(dossier), FEMALE)).toBe('1 escena · 1 sin lugar');
    expect(sectionSummary('places', places(dossier), MALE)).toBe(
      '1 lugar · 1 sin mapa · 1 sin uso',
    );
    expect(
      sectionSummary('encounters', dossierStatus(dossier).sections.encounters, ENCOUNTER),
    ).toBe('1 encuentro · 1 sin lugar');
  });

  test('a section with nothing to check only counts', () => {
    expect(sectionSummary('npcs', dossierStatus(makeDossier()).sections.npcs, PNJ)).toBe('1 PNJ');
  });
});

describe('totalsMessage', () => {
  test('adds the required data and the warnings, in the singular or the plural', () => {
    expect(totalsMessage(dossierStatus(emptyDossier()))).toBe('2 datos obligatorios');
    expect(totalsMessage(dossierStatus(makeDossier()))).toBe('4 avisos');
    const one = { ...emptyDossier(), title: 'Una', premise: '' };
    expect(totalsMessage(dossierStatus(one))).toBe('1 dato obligatorio');
    const both = { ...makeDossier(), title: '' };
    expect(totalsMessage(dossierStatus(both))).toBe('1 dato obligatorio · 4 avisos');
    expect(totalsMessage(dossierStatus(makeLinkedDossier()))).toBe('Todo en orden');
  });

  test('counts the required data of the sections together with the general data', () => {
    const linked = makeLinkedDossier();
    const scene = linked.scenes[0]!;
    const untitled = {
      ...linked,
      title: '',
      scenes: [
        { ...scene, title: '' },
        { ...scene, id: 'other', title: '' },
      ],
    };
    expect(totalsMessage(dossierStatus(untitled))).toMatch(/^3 datos obligatorios/);
  });

  test('one warning is not plural', () => {
    const linked = makeLinkedDossier();
    const one = { ...linked, scenes: [{ ...linked.scenes[0]!, placeIds: [] }] };
    expect(totalsMessage(dossierStatus(one))).toBe('1 aviso');
  });
});

describe('nextPending', () => {
  const all = dossierStatus(makeDossier()).pending;
  const some = (list: readonly DossierPending[]): SomePending => {
    if (!hasPending(list)) throw new Error('the sample dossier has pending entries');
    return list;
  };
  const pending = some(all);

  test('knows whether anything is pending', () => {
    expect(hasPending([])).toBe(false);
    expect(hasPending(all.slice(0, 1))).toBe(true);
  });

  test('starts at the first and goes on, round and round', () => {
    const first = nextPending(pending, null);
    expect(first).toEqual({ at: 0, entry: pending[0] });
    const second = nextPending(pending, { at: first.at, key: pendingKey(first.entry) });
    expect(second.at).toBe(1);
    const last = { at: pending.length - 1, key: pendingKey(pending.at(-1)!) };
    expect(nextPending(pending, last).at).toBe(0);
  });

  test('when the one it went to is fixed, the one that took its place is next', () => {
    const fixed = some(pending.slice(1));
    const next = nextPending(fixed, { at: 0, key: pendingKey(pending[0]) });
    expect(next.at).toBe(0);
    expect(next.entry).toBe(fixed[0]);
  });

  test('when the last one was fixed and it was the end of the list, it goes back to the start', () => {
    const last = { at: pending.length - 1, key: pendingKey(pending.at(-1)!) };
    const next = nextPending(some(pending.slice(0, -1)), last);
    expect(next.at).toBe(0);
  });

  test('tells entries apart by their place and reason', () => {
    expect(new Set(pending.map(pendingKey)).size).toBe(pending.length);
  });
});

describe('pendingKey', () => {
  test('keeps the parts of the key apart', () => {
    const [first] = dossierStatus({ ...makeLinkedDossier(), title: '' }).pending;
    expect(pendingKey(first!)).toBe('required|too_short|||title');
  });
});
