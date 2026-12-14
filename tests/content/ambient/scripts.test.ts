import { expect, test } from 'vitest';
import { loadAmbientScripts } from '../../../src/content/ambient';
import {
  AMBIENT_CATEGORIES,
  isValidAmbientScript,
} from '../../../src/domain/ambient/AmbientScript';

test('the library has about two dozen scripts and every one is valid', async () => {
  const scripts = await loadAmbientScripts();
  expect(scripts.length).toBeGreaterThanOrEqual(24);
  for (const script of scripts) expect(isValidAmbientScript(script), script.id).toBe(true);
});

test('ids are unique', async () => {
  const ids = (await loadAmbientScripts()).map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('every category has at least one script', async () => {
  const scripts = await loadAmbientScripts();
  for (const category of AMBIENT_CATEGORIES) {
    expect(
      scripts.some((s) => s.category === category),
      category,
    ).toBe(true);
  }
});

test('no description or name uses a generic masculine for people', async () => {
  const scripts = await loadAmbientScripts();
  for (const { id, name, description } of scripts) {
    expect(`${name} ${description}`, id).not.toMatch(/\b(un hombre|el hombre|los hombres)\b/i);
  }
});
