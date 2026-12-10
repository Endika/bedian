import { expect, test } from 'vitest';
import {
  sectionAncestors,
  sectionChildren,
  sectionPath,
  seeAlsoLinks,
} from '../../../src/application/compendium/rules';
import { ruleBook, ruleSections } from '../../fakes/compendiumData';

test('see also links the entries and skips the ids that are none', () => {
  expect(seeAlsoLinks(ruleBook, ['prone', 'missing', 'proficiency'])).toEqual([
    { name: 'Derribado', path: '/compendio/reglas/prone' },
    { name: 'Competencia', path: '/compendio/reglas/proficiency' },
  ]);
  expect(seeAlsoLinks(ruleBook, [])).toEqual([]);
});

test('a section path', () => {
  expect(sectionPath('x')).toBe('/compendio/capitulos/x');
});

test('ancestors run from the chapter down to the parent', () => {
  const [chapter, part, box] = ruleSections;
  if (!chapter || !part || !box) throw new Error('fixture');
  expect(sectionAncestors(ruleSections, chapter)).toEqual([]);
  expect(sectionAncestors(ruleSections, part)).toEqual([
    { name: 'Cómo jugar', path: '/compendio/capitulos/playing-the-game' },
  ]);
  expect(sectionAncestors(ruleSections, box)).toEqual([
    { name: 'Cómo jugar', path: '/compendio/capitulos/playing-the-game' },
    { name: 'El ritmo del juego', path: '/compendio/capitulos/the-rhythm-of-play' },
  ]);
});

test('children are the sections directly below', () => {
  expect(sectionChildren(ruleSections, 'playing-the-game')).toEqual([
    { name: 'El ritmo del juego', path: '/compendio/capitulos/the-rhythm-of-play' },
  ]);
  expect(sectionChildren(ruleSections, 'exceptions')).toEqual([]);
});
