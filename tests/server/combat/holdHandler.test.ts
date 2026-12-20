import { describe, expect, test } from 'vitest';
import { createHoldHandler } from '../../../src/server/combat/holdHandler';
import type { StoredCombat } from '../../../src/server/combat/ports';
import { fight, refused } from './fight';
import { ANA, ARIA, BEN, BRAN, CAMPAIGN, GM, GOB1, SHADE } from './world';

async function held() {
  const w = await fight();
  const hold = createHoldHandler({ store: w.boards, roles: w.boards, combats: w.combats });
  const ask = (user: string, tokenId: string, on = true, over: object = {}) =>
    hold(user, { campaignId: CAMPAIGN, tokenId, hold: on, ...over });
  return { ...w, ask };
}

describe('keeping a reaction', () => {
  test('is a creature of the person, out of its turn as well as in it', async () => {
    const w = await held();
    expect(await w.ask(ANA, ARIA)).toStrictEqual({ ok: true });
    expect(w.row(ARIA).holdReaction).toBe(true);
    expect(await w.ask(BEN, BRAN)).toStrictEqual({ ok: true });
    expect(w.row(BRAN).holdReaction).toBe(true);
    expect(await w.ask(ANA, ARIA, false)).toStrictEqual({ ok: true });
    expect(w.row(ARIA).holdReaction).toBe(false);
  });

  test('is any creature of the order for the game master', async () => {
    const w = await held();
    expect(await w.ask(GM, GOB1)).toStrictEqual({ ok: true });
    expect(w.row(GOB1).holdReaction).toBe(true);
  });

  test('moves the combat, so that the table is told', async () => {
    const w = await held();
    const before = w.combats.combat?.version;
    await w.ask(ANA, ARIA);
    expect(w.combats.combat?.version).toBe((before as number) + 1);
  });

  test('is refused to a player for a creature that is not theirs, saying only that it is not there', async () => {
    const w = await held();
    expect(await w.ask(ANA, BRAN)).toStrictEqual(refused('token_not_found'));
    expect(await w.ask(ANA, GOB1)).toStrictEqual(refused('token_not_found'));
    expect(await w.ask(ANA, 'a0000000-0000-4000-8000-0000000000ff')).toStrictEqual(
      refused('token_not_found'),
    );
    expect(w.row(BRAN).holdReaction).toBe(false);
  });

  test('is refused for a creature that is not in the order, and for a creature of the party that the group is not shown', async () => {
    const w = await held();
    expect(await w.ask(GM, 'a0000000-0000-4000-8000-0000000000ff')).toStrictEqual(
      refused('token_not_found'),
    );
    const w2 = await held();
    w2.token(ARIA).side = 'foe';
    w2.token(ARIA).visibleToParty = false;
    expect(await w2.ask(ANA, ARIA)).toStrictEqual(refused('token_not_found'));
  });

  test('is refused for a creature on the board that is not in the order, to its owner as well as to the game master', async () => {
    const w = await held();
    expect(await w.ask(GM, SHADE)).toStrictEqual(refused('token_not_found'));
    w.combats.combat = {
      ...(w.combats.combat as StoredCombat),
      combatants: (w.combats.combat as StoredCombat).combatants.filter(
        ({ tokenId }) => tokenId !== ARIA,
      ),
    };
    expect(await w.ask(ANA, ARIA)).toStrictEqual(refused('token_not_found'));
    expect(await w.ask(GM, ARIA)).toStrictEqual(refused('token_not_found'));
  });

  test('is refused when the board of the combat is gone', async () => {
    const w = await held();
    w.combats.combat = { ...(w.combats.combat as StoredCombat), boardId: 'gone' };
    expect(await w.ask(GM, ARIA)).toStrictEqual(refused('token_not_found'));
  });

  test('is refused to a stranger, for a body that is none, and when there is no combat or it just ended', async () => {
    const w = await held();
    expect(await w.ask('stranger', ARIA)).toStrictEqual(refused('campaign_not_found'));
    expect(await w.ask(ANA, ARIA, true, { hold: 'yes' })).toStrictEqual(refused('invalid_request'));
    w.combats.holdReaction = async () => false;
    expect(await w.ask(ANA, ARIA)).toStrictEqual(refused('no_combat'));
    w.combats.combat = null;
    expect(await w.ask(ANA, ARIA)).toStrictEqual(refused('no_combat'));
  });
});
