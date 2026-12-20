import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import { createSearchCore, createSearchHandler } from '../../../src/server/board/searchHandler';
import { createSecretsHandler } from '../../../src/server/board/secretsHandler';
import type { CombatRoller } from '../../../src/server/combat/combatRoller';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeCombats } from '../../fakes/fakeCombats';
import { createFakeSearchStore } from '../../fakes/fakeSearchStore';
import { BOARD, board, boardToken, T1, T2, visionFor } from './boardFixtures';

const KEY = 'e0000000-0000-4000-8000-000000000001';
const at = (x: number, y: number) => y * 8 + x;

const trap = (cells: number[]): Zone => ({
  id: 'losa-secreta',
  kind: 'trap',
  name: 'La losa que cede',
  dc: 18,
  skillId: null,
  cells,
  trap: {
    abilityId: 'dex',
    dc: 13,
    damage: '2d10',
    damageTypeId: 'bludgeoning',
    halfOnSuccess: true,
    conditionId: null,
    rearms: false,
  },
});

const lit = (zones: Zone[]): GridMap => ({
  ...openMap(8, 8),
  fog: false,
  ambientLight: 'bright',
  zones,
});

/** A table where Ana searches next to `zones`, rolling `natural`, with the bonus of Perception she has. */
function table(zones: Zone[], natural: number) {
  const boards = createFakeBoardStore(board({}, lit(zones)));
  boards.setRole('u1', 'player');
  boards.setRole('u2', 'player');
  boards.setRole('gm', 'gm');
  const combats = createFakeCombats(boards);
  const searches = createFakeSearchStore(boards, combats);
  const roller: CombatRoller = async (request) => ({
    ok: true,
    roll: { id: `roll-${request.requestKey}`, spec: request.spec, total: natural + 2, natural },
  });
  const core = createSearchCore({
    store: boards,
    searches,
    combats,
    roller,
    notice: {
      perceptionFor: () => srdPerception,
      skills: { of: async () => new Map([['perception', 2]]) },
    },
    visionFor,
    combatFor: () => srdCombat,
    sha256: webCryptoSha256,
  });
  const search = createSearchHandler({ store: boards, roles: boards, core });
  const secrets = createSecretsHandler({ store: boards, roles: boards, seats: boards });
  return { boards, combats, searches, search, secrets };
}

/** Everything a player, the table and the record can tell after a search. */
async function seen(zones: Zone[], natural: number, inCombat: boolean) {
  const { boards, combats, searches, search, secrets } = table(zones, natural);
  if (inCombat) {
    await combats.begin({
      combatId: 'c1',
      campaignId: boards.board.campaignId,
      boardId: BOARD,
      combatants: [
        {
          tokenId: T1,
          position: 0,
          initiative: 10,
          initiativeBonus: 0,
          surprised: false,
          controller: 'player',
          seatId: null,
        },
      ],
      events: [],
      startedBy: null,
    });
  }
  const answer = await search('u1', { boardId: BOARD, tokenId: T1, requestKey: KEY });
  return {
    answer,
    version: boards.board.version,
    lines: combats.events,
    keys: combats.keys,
    spent: combats.combat?.combatants,
    writtenVersion: searches.writes.map(({ boardVersion, found, doors }) => ({
      boardVersion,
      found,
      doors: doors === undefined,
    })),
    ana: await secrets('u1', { boardId: BOARD, viewer: 'party' }),
    ben: await secrets('u2', { boardId: BOARD, viewer: 'party' }),
    shownMap: boards.shown,
  };
}

describe.each([false, true])(
  'a search that fails and one with nothing to find (in a combat: %s)',
  (inCombat) => {
    test('answer the same, move the board the same and leave the same lines in the record', async () => {
      const nothing = await seen([], 5, inCombat);
      const missed = await seen([trap([at(2, 1)])], 5, inCombat);
      expect(missed.answer).toStrictEqual(nothing.answer);
      expect(missed.version).toBe(nothing.version);
      expect(missed.lines).toStrictEqual(nothing.lines);
      expect(missed.keys).toStrictEqual(nothing.keys);
      expect(missed.spent).toStrictEqual(nothing.spent);
      expect(missed.writtenVersion).toStrictEqual(nothing.writtenVersion);
      expect(missed.ana).toStrictEqual(nothing.ana);
      expect(missed.ben).toStrictEqual(nothing.ben);
      expect(missed.shownMap).toStrictEqual(nothing.shownMap);
    });

    test('also answer the same as a zone that is out of reach, or one that cannot be seen from there', async () => {
      const nothing = await seen([], 5, inCombat);
      const far = await seen([trap([at(7, 7)])], 5, inCombat);
      expect(far.answer).toStrictEqual(nothing.answer);
      expect(far.version).toBe(nothing.version);
      expect(far.lines).toStrictEqual(nothing.lines);
      expect(far.ana).toStrictEqual(nothing.ana);
    });

    test('tell the one who looked that it found nothing, and nothing of what was there', async () => {
      const { answer, ana } = await seen([trap([at(2, 1)])], 5, inCombat);
      expect(answer).toStrictEqual({
        ok: true,
        version: answer.ok ? answer.version : 0,
        total: 7,
        natural: 5,
        found: false,
      });
      expect(ana).toMatchObject({ ok: true, view: 'found', zones: [] });
      expect(JSON.stringify(await seen([trap([at(2, 1)])], 5, inCombat))).not.toMatch(
        /losa|cede|dex|bludgeoning|2d10|"dc"|"score"/,
      );
    });
  },
);

describe('a search that finds', () => {
  test('tells the difficulty to nobody, not even to the one who found it', async () => {
    const found = await seen([trap([at(2, 1)])], 17, false);
    expect(found.answer).toMatchObject({ ok: true, found: true, total: 19, natural: 17 });
    expect(Object.keys(found.answer)).toStrictEqual(['ok', 'version', 'total', 'natural', 'found']);
    expect(found.ana).toMatchObject({
      view: 'found',
      zones: [{ id: 'losa-secreta', kind: 'trap' }],
    });
    const told = JSON.stringify({
      answer: found.answer,
      ana: found.ana,
      ben: found.ben,
      lines: found.lines,
    });
    expect(told).not.toMatch(/cede|dex|bludgeoning|2d10|"dc"|"score"|\b18\b/);
  });

  test('tells only the one who found it', async () => {
    const found = await seen([trap([at(2, 1)])], 17, false);
    expect(found.ben).toMatchObject({ view: 'found', zones: [] });
  });

  test('is told apart from a miss only by what the one who looked is told', async () => {
    const hit = await seen([trap([at(2, 1)])], 17, false);
    const miss = await seen([trap([at(2, 1)])], 15, false);
    expect(hit.answer).toMatchObject({ found: true });
    expect(miss.answer).toMatchObject({ found: false });
    expect(hit.lines).toHaveLength(miss.lines.length);
    expect(hit.lines[0]?.body).toMatchObject({ what: 'check', label: 'Buscar' });
    expect(T2).toBeDefined();
  });
});

describe('a creature that hides near the one who looks', () => {
  const HIDER = 'a0000000-0000-4000-8000-0000000000f1';
  const FOE = 'a0000000-0000-4000-8000-0000000000f2';

  async function look(userId: string, tokenId: string, natural: number) {
    const { boards, search, secrets } = table([], natural);
    boards.board.tokens.push(
      boardToken({
        id: HIDER,
        side: 'foe',
        ownerId: null,
        label: 'Lobo',
        x: 2,
        y: 1,
        hidden: true,
        noticeDc: 18,
      }),
      boardToken({ id: FOE, side: 'foe', ownerId: null, label: 'Orco', x: 2, y: 2 }),
    );
    return {
      boards,
      again: () => search(userId, { boardId: BOARD, tokenId, requestKey: T2 }),
      answer: await search(userId, { boardId: BOARD, tokenId, requestKey: KEY }),
      ana: await secrets('u1', { boardId: BOARD, viewer: 'party' }),
    };
  }

  test('is found by whoever meets its difficulty, who is told a place and nothing of what it is', async () => {
    const { answer, ana } = await look('u1', T1, 16);
    expect(answer).toMatchObject({ ok: true, found: true });
    expect(ana).toMatchObject({ zones: [], stirs: [{ id: 'stir-0', cells: [at(2, 1)] }] });
    expect(JSON.stringify({ answer, ana })).not.toMatch(/Lobo|0000000000f1|"dc"|"score"/);
  });

  test('answers as if it were not there to whoever does not', async () => {
    const missed = await look('u1', T1, 15);
    expect(missed.answer).toMatchObject({ ok: true, found: false });
    expect(missed.ana).not.toHaveProperty('stirs');
  });

  test('is news again only in another place', async () => {
    const still = await look('u1', T1, 16);
    expect(await still.again()).toMatchObject({ ok: true, found: false });
    const moved = await look('u1', T1, 16);
    const hider = moved.boards.board.tokens.find(({ id }) => id === HIDER);
    Object.assign(hider as object, { x: 1, y: 2 });
    expect(await moved.again()).toMatchObject({ ok: true, found: true });
    expect(moved.boards.marks).toMatchObject([{ zoneId: HIDER, cells: [at(1, 2)] }]);
  });

  test('is no news to another of its side', async () => {
    const { answer } = await look('gm', FOE, 20);
    expect(answer).toMatchObject({ ok: true, found: false });
  });
});
