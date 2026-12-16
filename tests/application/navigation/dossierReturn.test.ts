import { expect, test } from 'vitest';
import {
  editorBack,
  mapEditorFromDossier,
} from '../../../src/application/navigation/dossierReturn';

const CAMPAIGN = 'abcdef12-2222-4333-8444-5555555555ab';
const MAP = '66666666-7777-4888-8999-000000000000';

test('the editor is opened with the dossier it came from', () => {
  expect(mapEditorFromDossier(MAP, CAMPAIGN)).toBe(`/bedian/mapas/${MAP}?dosier=${CAMPAIGN}`);
});

test('the way back goes to the dossier named by a campaign id', () => {
  expect(editorBack({ dosier: CAMPAIGN })).toStrictEqual({
    href: `/bedian/campanas/${CAMPAIGN}/dosier`,
    label: 'Dosier',
  });
});

test.each([
  ['nothing', {}],
  ['something that is not an id', { dosier: '../../salir' }],
  ['an id with a path after it', { dosier: `${CAMPAIGN}/x` }],
  ['an id in capitals', { dosier: CAMPAIGN.toUpperCase() }],
  ['another parameter', { otro: CAMPAIGN }],
])('with %s it goes back to the library', (_name, query) => {
  expect(editorBack(query)).toStrictEqual({ href: '/bedian/mapas', label: 'Mapas' });
});
