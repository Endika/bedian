import { expect, test } from 'vitest';
import type { BoardSummary } from '../../../../src/application/board/BoardGateway';
import { improvisedBoards } from '../../../../src/application/campaign/play/improvisedScenes';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const board = (boardId: string, sourceMapId: string | null | undefined): BoardSummary => ({
  id: boardId,
  name: boardId,
  version: 1,
  createdAt: '',
  active: false,
  ...(sourceMapId === undefined ? {} : { sourceMapId }),
});

const dossier = makeDossier({
  places: [
    { id: id(2), name: 'El pozo', description: '', secret: '', mapId: id(90) },
    { id: id(3), name: 'Sin mapa', description: '', secret: '', mapId: null },
  ],
});

test('leaves out the boards made from the map of a place of the dossier', () => {
  expect(
    improvisedBoards([board('a', id(90)), board('b', id(91))], dossier).map(
      ({ id: boardId }) => boardId,
    ),
  ).toStrictEqual(['b']);
});

test('counts a board made from no map as made up at the table', () => {
  expect(
    improvisedBoards([board('a', null), board('b', undefined)], dossier).map(
      ({ id: boardId }) => boardId,
    ),
  ).toStrictEqual(['a', 'b']);
});

test('keeps the order of the boards and lists none when the dossier plans them all', () => {
  expect(improvisedBoards([board('a', id(90))], dossier)).toStrictEqual([]);
  expect(improvisedBoards([], dossier)).toStrictEqual([]);
});
