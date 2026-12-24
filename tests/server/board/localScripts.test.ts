import { expect, test } from 'vitest';
import { scriptOf } from '../../../src/domain/ambient/placeTown';
import { scriptsOn } from '../../../src/server/board/localScripts';
import { MAREA, ODO } from '../../domain/ambient/townFixtures';
import { boardToken } from './boardFixtures';

const LIBRARY = [scriptOf(MAREA)];
const asked: string[] = [];
const townsfolk = {
  ofCampaign: async (campaignId: string) => {
    asked.push(campaignId);
    return [ODO];
  },
};
const token = (ambientScript: string | null) => boardToken({ side: 'ambient', ambientScript });

test('the people of the campaign are asked for only when some of them stand on the board', async () => {
  expect(await scriptsOn(LIBRARY, townsfolk, 'c1', [token('guardia')])).toBe(LIBRARY);
  expect(asked).toStrictEqual([]);
  expect(await scriptsOn(LIBRARY, townsfolk, 'c1', [token(ODO.id)])).toStrictEqual([
    ...LIBRARY,
    scriptOf(ODO),
  ]);
  expect(asked).toStrictEqual(['c1']);
});
