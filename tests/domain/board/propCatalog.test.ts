import { describe, expect, test } from 'vitest';
import {
  COVERS,
  MAX_PROP_SIDE,
  MIN_PROP_SIDE,
  PROP_CATALOG,
  PROP_TAGS,
  propById,
} from '../../../src/domain/board/propCatalog';

describe('the catalogue of props', () => {
  test('has between twenty and thirty props', () => {
    expect(PROP_CATALOG.length).toBeGreaterThanOrEqual(20);
    expect(PROP_CATALOG.length).toBeLessThanOrEqual(30);
  });

  test('gives every prop its own id, in lower case English letters and hyphens', () => {
    const ids = PROP_CATALOG.map((prop) => prop.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  test('gives every prop its own Spanish name and its own icon', () => {
    expect(new Set(PROP_CATALOG.map((prop) => prop.name)).size).toBe(PROP_CATALOG.length);
    expect(new Set(PROP_CATALOG.map((prop) => prop.icon)).size).toBe(PROP_CATALOG.length);
  });

  test('keeps the sides between one and three cells, whole', () => {
    for (const { id, width, height } of PROP_CATALOG) {
      for (const side of [width, height]) {
        expect({
          id,
          ok: Number.isInteger(side) && side >= MIN_PROP_SIDE && side <= MAX_PROP_SIDE,
        }).toStrictEqual({ id, ok: true });
      }
    }
  });

  test('knows the cover and the tags of every prop, with at least one tag', () => {
    for (const prop of PROP_CATALOG) {
      expect(COVERS).toContain(prop.cover);
      expect(prop.tags.length).toBeGreaterThan(0);
      expect(new Set(prop.tags).size).toBe(prop.tags.length);
      for (const tag of prop.tags) expect(PROP_TAGS).toContain(tag);
    }
  });

  test('lets nothing block sight without blocking movement, or span more than two cells a side', () => {
    for (const prop of PROP_CATALOG.filter((one) => one.blocksSight)) {
      expect({ id: prop.id, moves: prop.blocksMove }).toStrictEqual({ id: prop.id, moves: true });
      expect({ id: prop.id, fits: prop.width <= 2 && prop.height <= 2 }).toStrictEqual({
        id: prop.id,
        fits: true,
      });
    }
  });

  test('has what a crypt needs and the tags the planner will ask for', () => {
    expect(propById('sarcophagus')).toMatchObject({
      name: 'Sarcófago',
      width: 1,
      height: 2,
      blocksMove: true,
      blocksSight: false,
    });
    expect(propById('table')).toMatchObject({ width: 2, height: 1, blocksSight: false });
    expect(propById('column')).toMatchObject({
      blocksMove: true,
      blocksSight: true,
      cover: 'three_quarters',
    });
    expect(propById('chair')).toMatchObject({ blocksMove: false, cover: 'none' });
    for (const tag of PROP_TAGS) {
      expect({
        tag,
        props: PROP_CATALOG.filter((prop) => prop.tags.includes(tag)).length > 0,
      }).toStrictEqual({ tag, props: true });
    }
  });

  test('the ones the dossier of a crypt asks for are all there', () => {
    const ids = PROP_CATALOG.map((prop) => prop.id);
    for (const id of [
      'sarcophagus',
      'coffin',
      'gravestone',
      'altar',
      'statue',
      'column',
      'fountain',
      'well',
      'table',
      'chair',
      'bench',
      'bed',
      'bookshelf',
      'chest',
      'barrel',
      'crate',
      'brazier',
      'bonfire',
      'anvil',
      'throne',
      'rug',
      'rubble',
      'cobweb',
      'tree',
      'boulder',
    ]) {
      expect(ids).toContain(id);
    }
  });

  test('paints only the rug on the ground, and it is nothing to walk around', () => {
    expect(PROP_CATALOG.filter((prop) => prop.flat).map((prop) => prop.id)).toStrictEqual(['rug']);
    expect(propById('rug')).toMatchObject({ blocksMove: false, blocksSight: false, cover: 'none' });
  });

  test('finds a prop by id and nothing for an unknown one', () => {
    expect(propById('altar')?.name).toBe('Altar');
    expect(propById('dragon')).toBeUndefined();
  });
});
