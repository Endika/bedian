import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import {
  COVER_LABELS,
  ghostOf,
  PROP_TAG_LABELS,
  propRulesText,
  propSizeText,
  propsMatching,
} from '../../../../src/application/board/editor/propPicker';
import { COVERS, PROP_CATALOG, PROP_TAGS } from '../../../../src/domain/board/propCatalog';
import { placed, withProps } from '../../../domain/board/propFixtures';

describe('propsMatching', () => {
  const ids = (tag: Parameters<typeof propsMatching>[0], query: string) =>
    propsMatching(tag, query).map((prop) => prop.id);

  test('lists the whole catalogue, in order, for no tag and no words', () => {
    expect(propsMatching(null, '')).toStrictEqual(PROP_CATALOG);
    expect(propsMatching(null, '   ')).toStrictEqual(PROP_CATALOG);
  });

  test('keeps the props of a place', () => {
    expect(ids('forest', '')).toStrictEqual([
      'gravestone',
      'fountain',
      'well',
      'bench',
      'bonfire',
      'tree',
      'boulder',
    ]);
    expect(ids('tavern', '')).not.toContain('sarcophagus');
  });

  test('finds a name whatever the case or the accents', () => {
    expect(ids(null, 'SARCOFAGO')).toStrictEqual(['sarcophagus']);
    expect(ids(null, 'estanteria')).toStrictEqual(['bookshelf']);
    expect(ids(null, 'arbol')).toStrictEqual(['tree']);
  });

  test('finds a part of a name, and asks for every word', () => {
    expect(ids(null, 'ca')).toStrictEqual(['bed', 'crate', 'boulder']);
    expect(ids(null, 'roca grande')).toStrictEqual(['boulder']);
    expect(ids(null, 'roca mesa')).toStrictEqual([]);
  });

  test('joins the tag and the words', () => {
    expect(ids('crypt', 'ata')).toStrictEqual(['coffin']);
    expect(ids('tavern', 'ata')).toStrictEqual([]);
  });
});

describe('the words of the catalogue panel', () => {
  test('every place and every cover has its Spanish name', () => {
    expect(Object.keys(PROP_TAG_LABELS).sort()).toStrictEqual([...PROP_TAGS].sort());
    expect(Object.keys(COVER_LABELS).sort()).toStrictEqual([...COVERS].sort());
  });

  test('sizes read as cells', () => {
    expect(propSizeText({ width: 1, height: 1 })).toBe('1 casilla');
    expect(propSizeText({ width: 1, height: 2 })).toBe('1×2 casillas');
    expect(propSizeText({ width: 2, height: 1 })).toBe('2×1 casillas');
    expect(propSizeText({ width: 2, height: 2 })).toBe('2×2 casillas');
  });

  test('the rules of a prop say its cover and what it blocks', () => {
    const base = { cover: 'half', blocksMove: false, blocksSight: false } as const;
    expect(propRulesText(base)).toBe('Cobertura media (+2); no bloquea nada.');
    expect(propRulesText({ ...base, blocksMove: true })).toBe(
      'Cobertura media (+2); bloquea el paso.',
    );
    expect(propRulesText({ ...base, blocksSight: true })).toBe(
      'Cobertura media (+2); bloquea la vista.',
    );
    expect(propRulesText({ cover: 'three_quarters', blocksMove: true, blocksSight: true })).toBe(
      'Cobertura de tres cuartos (+5); bloquea el paso y la vista.',
    );
    expect(propRulesText({ ...base, cover: 'none' })).toBe('Sin cobertura; no bloquea nada.');
  });
});

describe('ghostOf', () => {
  const map = withProps(blankMap(6, 5), [placed('chest', 3, 1, 0, 'c')]);

  test('gives the cells the prop would take, turned, and that it fits', () => {
    expect(ghostOf(map, { propId: 'sarcophagus', rotation: 90 }, { x: 1, y: 1 })).toStrictEqual({
      box: { x: 1, y: 1, width: 2, height: 1 },
      fits: true,
    });
  });

  test('says it does not fit over another prop or outside', () => {
    expect(ghostOf(map, { propId: 'sarcophagus', rotation: 90 }, { x: 2, y: 1 })?.fits).toBe(false);
    expect(ghostOf(map, { propId: 'sarcophagus', rotation: 0 }, { x: 0, y: 4 })?.fits).toBe(false);
  });

  test('has nothing for an id that is not in the catalogue', () => {
    expect(ghostOf(map, { propId: 'dragon', rotation: 0 }, { x: 0, y: 0 })).toBeNull();
  });
});
