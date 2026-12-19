import { expect } from 'vitest';
import type { Fighter, FighterAttack } from '../../../src/server/combat/ports';
import { openMap } from '../../domain/board/moveFixtures';
import { ARIA, BRAN, CAMPAIGN, GM, GOB1, GOB2, KEY, ORC, SHADE, world } from './world';

const NATURALS = [20, 10, 15, 5];

const sword: FighterAttack = {
  source: 'weapon',
  id: 'longsword',
  name: 'Espada larga',
  bonus: 5,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  damage: [{ dice: '1d8+3', damageTypeId: 'slashing' }],
};
const bow: FighterAttack = {
  source: 'weapon',
  id: 'longbow',
  name: 'Arco largo',
  bonus: 4,
  reachFeet: null,
  normalFeet: 150,
  longFeet: 600,
  damage: [{ dice: '1d8+2', damageTypeId: 'piercing' }],
};
const dagger: FighterAttack = {
  source: 'weapon',
  id: 'dagger',
  name: 'Daga',
  bonus: 4,
  reachFeet: 5,
  normalFeet: 20,
  longFeet: 60,
  damage: [{ dice: '1d4+2', damageTypeId: 'piercing' }],
};
const claws: FighterAttack = {
  source: 'entry',
  id: 'Garras',
  name: 'Garras',
  bonus: 4,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  damage: [{ dice: '1d6+2', damageTypeId: 'slashing' }],
};
const flames: FighterAttack = {
  ...claws,
  id: 'Llamas',
  name: 'Llamas',
  damage: [
    { dice: '1d6', damageTypeId: 'slashing' },
    { dice: '2d4', damageTypeId: 'fire' },
  ],
};
const sting: FighterAttack = {
  ...claws,
  id: 'Aguijón',
  name: 'Aguijón',
  damage: [{ dice: '1', damageTypeId: 'piercing' }],
};
const grab: FighterAttack = { ...claws, id: 'Presa', name: 'Presa', damage: [] };

export const aria: Fighter = {
  initiativeModifier: 0,
  attacksPerAction: 2,
  armorClass: 16,
  temporaryHitPoints: 0,
  attacks: [sword, bow, dagger],
};
export const goblin: Fighter = {
  initiativeModifier: 0,
  attacksPerAction: 1,
  armorClass: 13,
  attacks: [claws, flames, sting, grab],
};

/**
 * Aria (Ana's, position 1) with a sword, a bow and a dagger, two goblins by her side, Bran (Ben's) behind her and an
 * orc far off. The naturals the test pushes are the ones after the four of initiative.
 */
export async function fight(options: { extra?: string[] } = {}) {
  const w = world({ naturals: [...NATURALS, ...(options.extra ?? []).map(() => 8)] });
  for (const [id, x, y] of [
    [ARIA, 1, 1],
    [BRAN, 0, 1],
    [GOB1, 2, 1],
    [GOB2, 3, 1],
    [ORC, 7, 1],
    [SHADE, 4, 1],
  ] as const) {
    Object.assign(w.token(id), { x, y });
  }
  w.boards.board.map = { ...openMap(40, 8), fog: false };
  w.fighters.fighters.set(ARIA, aria);
  w.fighters.fighters.set(GOB1, goblin);
  w.fighters.fighters.set(GOB2, goblin);
  w.fighters.fighters.set(ORC, { ...goblin, armorClass: 15 });
  w.fighters.fighters.set(SHADE, { ...goblin, armorClass: 12 });
  const started = await w.start(GM, {
    campaignId: CAMPAIGN,
    requestKey: KEY,
    tokenIds: [ARIA, BRAN, GOB1, GOB2, ORC, ...(options.extra ?? [])],
  });
  expect(started.ok).toBe(true);
  for (const id of [GOB1, GOB2, ORC, SHADE])
    Object.assign(w.token(id), { hpCurrent: 30, hpMax: 30 });
  const before = w.combats.events.length;
  const asked = w.dice.requests.length;
  let count = 0;
  const nextKey = () => {
    count += 1;
    return `f0000000-0000-4000-8000-${String(count).padStart(12, '0')}`;
  };
  const act = (user: string, what: object, over: { key?: string; tokenId?: string } = {}) =>
    w.act(user, {
      campaignId: CAMPAIGN,
      requestKey: over.key ?? nextKey(),
      tokenId: over.tokenId ?? ARIA,
      act: what,
    });
  const swing = (
    user: string,
    targetId: string,
    source: object = { weaponId: 'longsword' },
    extra: object = {},
    over: { key?: string; tokenId?: string } = {},
  ) => act(user, { kind: 'attack', targetId, source, ...extra }, over);
  /** The rolls asked for since the combat began. */
  const requests = () => w.dice.requests.slice(asked);
  const lines = () => w.combats.events.slice(before);
  const row = (tokenId: string) =>
    w.combats.combat?.combatants.find((one) => one.tokenId === tokenId) as NonNullable<
      typeof w.combats.combat
    >['combatants'][number];
  const fresh = () => Object.assign(row(ARIA), { attacksMade: 0, actionUsed: false });
  const passTo = (tokenId: string) =>
    Object.assign(w.combats.combat as object, { position: row(tokenId).position });
  const roll = (...naturals: number[]) => w.dice.naturals.push(...naturals);
  return { ...w, act, swing, requests, lines, row, roll, passTo, fresh, nextKey };
}

export const ok = (reply: { ok: boolean }) => expect(reply).toMatchObject({ ok: true });
export const refused = (error: string) => ({ ok: false, error });

export const bodyOf = (event: { body: unknown }) => event.body as Record<string, unknown>;
export const rollLinesOf = (events: { kind: string; body: unknown }[]) =>
  events.filter((event) => event.kind === 'combat_roll');
