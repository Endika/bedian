import { describe, expect, test } from 'vitest';
import {
  barCounts,
  firstRequired,
  firstToFix,
  firstWarning,
  LISTED_WARNINGS,
  liveFieldError,
  requiredKeys,
  touchKey,
  warningLines,
  warningsKey,
} from '../../../../src/application/campaign/dossier/dossierSaveCheck';
import type { DossierPending } from '../../../../src/application/campaign/dossier/dossierStatus';
import { dossierStatus } from '../../../../src/application/campaign/dossier/dossierStatus';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import {
  id,
  makeDossier,
  makeLinkedDossier,
} from '../../../domain/campaign/dossier/dossierFixtures';

const pendingOf = (dossier: Dossier) => dossierStatus(dossier).pending;

const scenes = (count: number): Dossier['scenes'] =>
  Array.from({ length: count }, (_, n) => ({
    id: id(100 + n),
    title: `  Escena ${n + 1}  `,
    summary: '',
    placeIds: [],
    npcIds: [],
    treasureIds: [],
  }));

describe('touchKey', () => {
  test('names the item and the field, and is the general data when there is no item', () => {
    expect(touchKey(null, 'title')).toBe('null|title');
    expect(touchKey(id(3), 'name')).toBe(`${id(3)}|name`);
  });
});

describe('warningLines', () => {
  test('says each warning in plain words, grouped by what is missing', () => {
    expect(warningLines(makeDossier(), pendingOf(makeDossier()))).toEqual({
      lines: [
        'La escena 1, "La entrada", no tiene lugar',
        'El encuentro 1, "Ratas", no tiene lugar',
        'El lugar "El pozo" no tiene mapa',
        'El lugar "El pozo" no se usa en ninguna escena ni encuentro',
      ],
      more: null,
    });
  });

  test('numbers the item by its place in the list and trims its name', () => {
    const dossier = makeDossier({ scenes: scenes(2) });
    expect(warningLines(dossier, pendingOf(dossier)).lines.slice(0, 2)).toEqual([
      'La escena 1, "Escena 1", no tiene lugar',
      'La escena 2, "Escena 2", no tiene lugar',
    ]);
  });

  test('lists as many as the cap and counts the rest', () => {
    const exact = makeLinkedDossier();
    const full = { ...exact, scenes: scenes(LISTED_WARNINGS) };
    expect(warningLines(full, pendingOf(full))).toMatchObject({ more: null });
    expect(warningLines(full, pendingOf(full)).lines).toHaveLength(LISTED_WARNINGS);
    const over = { ...exact, scenes: scenes(LISTED_WARNINGS + 3) };
    const listed = warningLines(over, pendingOf(over));
    expect(listed.lines).toHaveLength(LISTED_WARNINGS);
    expect(listed.more).toBe('y 3 más');
  });

  test('leaves out what blocks saving, which is not a warning', () => {
    const blocked = makeDossier({
      title: '',
      npcs: [{ ...makeDossier().npcs[0]!, name: '' }],
    });
    const pending = pendingOf(blocked);
    expect(pending.some((entry) => entry.kind === 'required')).toBe(true);
    expect(warningLines(blocked, pending)).toEqual(
      warningLines(makeDossier(), pendingOf(makeDossier())),
    );
  });

  test('has nothing to say of a dossier with nothing pending', () => {
    const linked = makeLinkedDossier();
    expect(warningLines(linked, pendingOf(linked))).toEqual({ lines: [], more: null });
  });
});

describe('barCounts', () => {
  test('is silent when nothing is pending', () => {
    expect(barCounts([])).toEqual({ required: null, warned: null });
  });

  test('counts what blocks saving and what only warns, each in its number', () => {
    expect(barCounts(pendingOf(makeDossier()))).toEqual({ required: null, warned: '4 avisos' });
    const one = makeDossier({ title: '', scenes: [] });
    expect(barCounts(pendingOf(one))).toEqual({
      required: 'Falta 1 dato obligatorio',
      warned: '3 avisos',
    });
    const two = makeDossier({ title: '', premise: '', scenes: [], places: [] });
    expect(barCounts(pendingOf(two))).toEqual({
      required: 'Faltan 2 datos obligatorios',
      warned: '1 aviso',
    });
  });
});

describe('where to go', () => {
  test('the first thing to fix is what blocks saving, even after a warning', () => {
    const pending = pendingOf(makeDossier({ npcs: [{ ...makeDossier().npcs[0]!, name: '' }] }));
    expect(pending[0]!.kind).toBe('warning');
    expect(firstToFix(pending)).toBe(firstRequired(pending));
    expect(firstToFix(pending)).toMatchObject({ kind: 'required', target: { section: 'npcs' } });
  });

  test('with only warnings it is the first of them; with nothing, nothing', () => {
    const pending = pendingOf(makeDossier());
    expect(firstToFix(pending)).toBe(pending[0]);
    expect(firstWarning(pending)).toBe(pending[0]);
    expect(firstRequired(pending)).toBeUndefined();
    expect(firstToFix([])).toBeUndefined();
    expect(firstWarning([])).toBeUndefined();
  });
});

describe('warningsKey', () => {
  test('is empty without warnings and ignores what blocks saving', () => {
    expect(warningsKey(pendingOf(makeLinkedDossier()))).toBe('');
    const blocked = makeLinkedDossier();
    expect(warningsKey(pendingOf({ ...blocked, title: '' }))).toBe('');
  });

  test('joins the keys of the warnings with a semicolon', () => {
    const pending = pendingOf(makeDossier());
    const warnings = pending.filter((entry) => entry.kind === 'warning');
    expect(warnings.length).toBeGreaterThan(1);
    expect(warningsKey(pending)).toBe(
      warnings
        .map((w) => [w.kind, w.reason, w.target.section, w.target.itemId, w.target.field].join('|'))
        .join(';'),
    );
    expect(warningsKey(pending)).toContain(';');
  });

  test('is the same for the same warnings and changes with the set', () => {
    const before = warningsKey(pendingOf(makeDossier()));
    expect(warningsKey(pendingOf(makeDossier({ title: 'Otro título' })))).toBe(before);
    expect(warningsKey(pendingOf(makeDossier({ scenes: [] })))).not.toBe(before);
    expect(warningsKey(pendingOf(makeDossier({ scenes: scenes(1) })))).not.toBe(before);
  });
});

describe('live errors', () => {
  const blank = makeDossier({ title: '', npcs: [{ ...makeDossier().npcs[0]!, name: ' ' }] });
  const pending = pendingOf(blank);
  const NOT_BLANK = 'Este campo no puede quedarse en blanco: escribe algo.';

  test('a field that has not been in says nothing, whatever is wrong with it', () => {
    expect(
      liveFieldError(pending, new Set(), { itemId: null, field: 'title' }, 'title'),
    ).toBeNull();
  });

  test('a field that has been in says what the save would say of it', () => {
    const touched = new Set([touchKey(null, 'title'), touchKey(id(3), 'name')]);
    expect(liveFieldError(pending, touched, { itemId: null, field: 'title' }, 'title')).toBe(
      NOT_BLANK,
    );
    expect(liveFieldError(pending, touched, { itemId: id(3), field: 'name' }, 'npcs[0].name')).toBe(
      NOT_BLANK,
    );
  });

  test('a field that has not been in says nothing even when another has', () => {
    const touched = new Set([touchKey(null, 'premise')]);
    expect(liveFieldError(pending, touched, { itemId: null, field: 'title' }, 'title')).toBeNull();
    expect(
      liveFieldError(pending, touched, { itemId: id(3), field: 'name' }, 'npcs[0].name'),
    ).toBeNull();
  });

  test('a warning on the same field is not an error to show', () => {
    const target = { section: 'npcs', itemId: id(3), field: 'name' } as const;
    const touched = new Set([touchKey(id(3), 'name')]);
    const at = { itemId: id(3), field: 'name' };
    const warning: DossierPending = { kind: 'warning', reason: 'place_unused', target };
    const required: DossierPending = { kind: 'required', reason: 'too_short', target };
    expect(liveFieldError([warning], touched, at, 'npcs[0].name')).toBeNull();
    expect(liveFieldError([warning, required], touched, at, 'npcs[0].name')).toBe(
      'Este campo no puede quedarse en blanco: escribe algo.',
    );
  });

  test('a field that is fine, or another with the same name, says nothing', () => {
    const touched = new Set([
      touchKey(null, 'premise'),
      touchKey(null, 'name'),
      touchKey(id(3), 'title'),
    ]);
    expect(
      liveFieldError(pending, touched, { itemId: null, field: 'premise' }, 'premise'),
    ).toBeNull();
    expect(liveFieldError(pending, touched, { itemId: null, field: 'name' }, 'name')).toBeNull();
    expect(liveFieldError(pending, touched, { itemId: id(3), field: 'title' }, 'x')).toBeNull();
  });

  test('uses the limit of the field for a text that is too long', () => {
    const long = pendingOf(makeDossier({ hook: 'x'.repeat(601) }));
    const touched = new Set([touchKey(null, 'hook')]);
    expect(liveFieldError(long, touched, { itemId: null, field: 'hook' }, 'hook')).toBe(
      'Este texto no cabe: como mucho 600 caracteres.',
    );
  });

  test('a failed save marks every field that blocks it, and none that only warns', () => {
    expect(requiredKeys(pending)).toEqual([touchKey(null, 'title'), touchKey(id(3), 'name')]);
    expect(requiredKeys(pendingOf(makeDossier()))).toEqual([]);
  });
});
