import { describe, expect, test } from 'vitest';
import { sizeNotice } from '../../../../src/application/campaign/dossier/dossierSize';
import {
  compactDossier,
  MAX_DOSSIER_BYTES,
} from '../../../../src/domain/campaign/dossier/parseDossier';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const bytes = (text: string) => new TextEncoder().encode(text).length;

/** A dossier whose compact form takes exactly `target` bytes: the premise is stretched with ASCII. */
function weighing(target: number) {
  const base = makeDossier({ premise: '' });
  const rest = bytes(JSON.stringify(compactDossier(base)));
  const dossier = makeDossier({ premise: 'a'.repeat(target - rest) });
  expect(bytes(JSON.stringify(compactDossier(dossier)))).toBe(target);
  return dossier;
}

describe('sizeNotice', () => {
  test('says nothing while there is plenty of room', () => {
    expect(sizeNotice(makeDossier())).toBeNull();
    expect(sizeNotice(weighing(Math.ceil(MAX_DOSSIER_BYTES * 0.8) - 1))).toBeNull();
  });

  test('says how much it takes from 80 % of the limit on', () => {
    expect(sizeNotice(weighing(Math.ceil(MAX_DOSSIER_BYTES * 0.8)))).toBe(
      'El dosier ocupa 19,3 de 24 KB: te queda poco margen.',
    );
    expect(sizeNotice(weighing(MAX_DOSSIER_BYTES))).toBe(
      'El dosier ocupa 24,0 de 24 KB: te queda poco margen.',
    );
  });

  test('says it cannot be saved once it is over the limit', () => {
    expect(sizeNotice(weighing(MAX_DOSSIER_BYTES + 1))).toBe(
      'El dosier pesa 24,1 KB y el máximo es 24 KB: acorta textos o quita elementos para poder guardarlo.',
    );
  });

  test('counts bytes, not characters', () => {
    const base = weighing(MAX_DOSSIER_BYTES);
    const heavier = { ...base, premise: `${base.premise.slice(1)}ñ` };
    expect(sizeNotice(heavier)).toContain('pesa');
  });
});
