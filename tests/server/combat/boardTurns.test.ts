import { describe, expect, test } from 'vitest';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { createCombatTurns } from '../../../src/server/combat/boardTurns';
import { ARIA, BRAN, CAMPAIGN, GM, GOB1, GOB2, KEY, LIA, ORC, world } from './world';

const NATURALS = [20, 10, 15, 5];

async function begun() {
  const w = world({ naturals: [...NATURALS] });
  await w.start(GM, {
    campaignId: CAMPAIGN,
    requestKey: KEY,
    tokenIds: [ARIA, BRAN, GOB1, GOB2, ORC],
  });
  const turns = createCombatTurns({
    combats: w.combats,
    combatFor: (profileId) => (profileId === 'srd-5.2' ? srdCombat : null),
  });
  const standing = (tokenId: string) => turns.standing(w.boards.board, w.token(tokenId));
  const row = (tokenId: string) =>
    w.combats.combat?.combatants.find((one) => one.tokenId === tokenId) as NonNullable<
      typeof w.combats.combat
    >['combatants'][number];
  return { ...w, standing, row };
}

describe('where a token stands in a combat', () => {
  test('is nowhere when there is no combat, or it is on another board', async () => {
    const w = world();
    const turns = createCombatTurns({ combats: w.combats, combatFor: () => srdCombat });
    expect(await turns.standing(w.boards.board, w.token(ARIA))).toStrictEqual({ kind: 'none' });
    const b = await begun();
    expect(await b.standing(ARIA)).toMatchObject({ kind: 'turn' });
    (b.combats.combat as NonNullable<typeof b.combats.combat>).boardId = 'other';
    expect(await b.standing(ARIA)).toStrictEqual({ kind: 'none' });
  });

  test('is outside when the combat does not have the token in its order', async () => {
    const w = await begun();
    expect(await w.standing(LIA)).toStrictEqual({
      kind: 'outside',
    });
  });

  test('is waiting when the turn is of another slot', async () => {
    const w = await begun();
    expect(await w.standing(BRAN)).toStrictEqual({ kind: 'waiting' });
  });

  test('has its speed in its own turn, the turn it is in and the feet of nobody else', async () => {
    const w = await begun();
    expect(await w.standing(ARIA)).toStrictEqual({
      kind: 'turn',
      combatId: w.combats.combat?.id,
      round: 1,
      position: 1,
      remainingFeet: 30,
      prone: false,
    });
  });

  test('has what it walked taken away and a dash adding its speed again', async () => {
    const w = await begun();
    w.row(ARIA).movedFeet = 25;
    expect(await w.standing(ARIA)).toMatchObject({ remainingFeet: 5 });
    w.row(ARIA).dashes = 1;
    expect(await w.standing(ARIA)).toMatchObject({ remainingFeet: 35 });
    w.row(ARIA).dashes = 2;
    w.row(ARIA).movedFeet = 90;
    expect(await w.standing(ARIA)).toMatchObject({ remainingFeet: 0 });
    w.row(ARIA).movedFeet = 100;
    expect(await w.standing(ARIA)).toMatchObject({ remainingFeet: 0 });
  });

  test('has what the conditions and exhaustion leave of its speed', async () => {
    const w = await begun();
    w.token(ARIA).exhaustion = 2;
    expect(await w.standing(ARIA)).toMatchObject({ remainingFeet: 20 });
    w.token(ARIA).conditions = ['grappled'];
    expect(await w.standing(ARIA)).toMatchObject({ remainingFeet: 0 });
  });

  test('says when it is on the ground', async () => {
    const w = await begun();
    w.token(ARIA).conditions = ['prone'];
    expect(await w.standing(ARIA)).toMatchObject({ prone: true });
  });

  test('has no feet at all when it is not on its feet', async () => {
    const w = await begun();
    w.token(ARIA).hpCurrent = 0;
    expect(await w.standing(ARIA)).toMatchObject({ kind: 'turn', remainingFeet: 0 });
  });

  test('is unavailable for rules the server does not play', async () => {
    const w = await begun();
    w.boards.board.profileId = 'house';
    expect(await w.standing(ARIA)).toStrictEqual({ kind: 'unavailable' });
  });

  test('shares nothing between the creatures of a group, each walks its own', async () => {
    const w = await begun();
    w.combats.combat = {
      ...(w.combats.combat as NonNullable<typeof w.combats.combat>),
      position: w.row(GOB1).position,
    };
    w.row(GOB1).movedFeet = 30;
    expect(await w.standing(GOB1)).toMatchObject({ remainingFeet: 0 });
    expect(await w.standing(GOB2)).toMatchObject({ remainingFeet: 30 });
  });
});
