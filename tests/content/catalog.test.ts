import { describe, expect, test } from 'vitest';
import { catalog } from '../../src/content/catalog';
import { loadMonsterIndex } from '../../src/content/srd-5.2';
import type { Dossier } from '../../src/domain/campaign/dossier/Dossier';
import { parseFoePart } from '../../src/domain/campaign/dossier/foeText';
import { parseDossier } from '../../src/domain/campaign/dossier/parseDossier';
import { isValidCatalogEntry } from '../../src/domain/catalog/CatalogEntry';

test('the three example adventures are valid entries', () => {
  expect(catalog).toHaveLength(3);
  expect(catalog.every(isValidCatalogEntry)).toBe(true);
});

test('adventures have unique slugs', () => {
  expect(new Set(catalog.map((entry) => entry.slug)).size).toBe(catalog.length);
});

const MAX_DOSSIER_BYTES = 24 * 1024;

async function monsterNames(): Promise<Set<string>> {
  const index = await loadMonsterIndex();
  return new Set(index.map((monster) => monster.name));
}

const texts = (dossier: Dossier): string[] =>
  [
    [dossier.title, dossier.premise, dossier.hook],
    dossier.scenes.flatMap((s) => [s.title, s.summary]),
    dossier.places.flatMap((p) => [p.name, p.description, p.secret]),
    dossier.npcs.flatMap((n) => [n.name, n.role, n.personality, n.goal, n.secret]),
    dossier.encounters.flatMap((e) => [e.title, e.notes]),
    dossier.treasures.flatMap((t) => [t.name, t.where, t.notes]),
    dossier.secrets.flatMap((s) => [s.text, s.revealWhen]),
  ].flat();

describe.each(catalog.map((entry) => [entry.slug, entry] as const))('%s dossier', (_, entry) => {
  const { dossier } = entry;

  test('parses unchanged and fits in 24 KB', () => {
    const parsed = parseDossier(dossier);
    expect(parsed).toEqual({ ok: true, dossier, cleaned: [] });
    expect(new TextEncoder().encode(JSON.stringify(dossier)).length).toBeLessThanOrEqual(
      MAX_DOSSIER_BYTES,
    );
  });

  test('keeps the title of its entry and has 4 to 6 scenes', () => {
    expect(dossier.title).toBe(entry.title);
    expect(dossier.scenes.length).toBeGreaterThanOrEqual(4);
    expect(dossier.scenes.length).toBeLessThanOrEqual(6);
  });

  test('has every section filled and no empty secret fields', () => {
    for (const section of [
      dossier.places,
      dossier.npcs,
      dossier.encounters,
      dossier.treasures,
      dossier.secrets,
    ]) {
      expect(section.length).toBeGreaterThan(0);
    }
    for (const npc of dossier.npcs) {
      expect([npc.role, npc.personality, npc.goal, npc.secret].every((t) => t !== '')).toBe(true);
    }
    for (const secret of dossier.secrets) expect(secret.revealWhen).not.toBe('');
  });

  test('links every scene and encounter to a place of the same dossier', () => {
    const placeIds = new Set(dossier.places.map((place) => place.id));
    for (const scene of dossier.scenes) {
      expect(scene.placeIds.length, scene.title).toBeGreaterThan(0);
      for (const id of scene.placeIds) expect(placeIds.has(id), scene.title).toBe(true);
    }
    for (const encounter of dossier.encounters) {
      expect(encounter.placeId, encounter.title).not.toBeNull();
      expect(placeIds.has(encounter.placeId ?? ''), encounter.title).toBe(true);
    }
  });

  test('puts every person and treasure in a scene of the same dossier', () => {
    for (const [field, items] of [
      ['npcIds', dossier.npcs],
      ['treasureIds', dossier.treasures],
    ] as const) {
      const used = new Set(dossier.scenes.flatMap((scene) => scene[field]));
      expect(used).toEqual(new Set(items.map((item) => item.id)));
    }
  });

  test('names every foe as "N × Name" with a Spanish SRD monster', async () => {
    const names = await monsterNames();
    for (const encounter of dossier.encounters) {
      for (const part of encounter.foes.split('; ')) {
        const foe = parseFoePart(part);
        expect(foe, `${encounter.title}: ${part}`).not.toBeNull();
        expect(names.has(foe?.name ?? ''), `${encounter.title}: ${part}`).toBe(true);
      }
    }
  });

  test('makes one of a person of the story and the foe they are', async () => {
    const index = await loadMonsterIndex();
    for (const encounter of dossier.encounters) {
      for (const { monsterId, name } of encounter.foeList) {
        const creature = index.find(({ id }) => id === monsterId)?.name as string;
        const person = dossier.npcs.find(({ role }) => role.startsWith(creature));
        expect(name, `${encounter.title}: ${creature}`).toBe(person?.name);
      }
    }
  });

  test('uses no generic masculine for people', () => {
    for (const text of texts(dossier)) {
      expect(text).not.toMatch(
        /\b(un hombre|el hombre|los hombres|los (aventureros|jugadores|viajeros|aldeanos|vecinos|ciudadanos|barqueros|campesinos|héroes)|todos los)\b/i,
      );
    }
  });
});

test('the monster names come from the Spanish index', async () => {
  const names = await monsterNames();
  expect(names.has('Esqueleto')).toBe(true);
  expect(names.has('Skeleton')).toBe(false);
});
