import { describe, expect, test } from 'vitest';
import {
  adjustHitPoints,
  editIssues,
  MAX_COINS,
  MAX_KEEPSAKES,
  MAX_STACK,
  MAX_TEMPORARY_HIT_POINTS,
  parseCount,
  renamed,
  tidied,
  withCoins,
  withCurrentHitPoints,
  withEquipped,
  withExperience,
  withItem,
  withKeepsake,
  withNotes,
  withoutItem,
  withoutKeepsake,
  withPersonality,
  withQuantity,
  withRestoredItem,
  withTemporaryHitPoints,
} from '../../../../src/application/character/sheet/edits';
import type { Character } from '../../../../src/domain/character/Character';
import { fighterAt } from '../../../domain/character/levelUpFixtures';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();
const base = (hit: Character['hitPoints']): Character => fighterAt(1, 0, { hitPoints: hit });

describe('parseCount', () => {
  test('takes whole numbers only', () => {
    expect(parseCount('12')).toBe(12);
    expect(parseCount(' 7 ')).toBe(7);
    expect(parseCount('0')).toBe(0);
    expect(parseCount('9999999')).toBe(9999999);
    for (const bad of ['', '-1', '1.5', 'a', '12345678', '1 2']) expect(parseCount(bad)).toBeNull();
  });
});

describe('hit points', () => {
  test('healing stops at the maximum', () => {
    expect(adjustHitPoints(base({ current: 8, temporary: 2 }), 12, 5).hitPoints).toStrictEqual({
      current: 12,
      temporary: 2,
    });
    expect(adjustHitPoints(base({ current: 8, temporary: 0 }), 12, 0).hitPoints.current).toBe(8);
    expect(adjustHitPoints(base({ current: 8, temporary: 0 }), 12, 4).hitPoints.current).toBe(12);
  });

  test('damage takes the temporary points first and stops at zero', () => {
    expect(adjustHitPoints(base({ current: 8, temporary: 3 }), 12, -2).hitPoints).toStrictEqual({
      current: 8,
      temporary: 1,
    });
    expect(adjustHitPoints(base({ current: 8, temporary: 3 }), 12, -5).hitPoints).toStrictEqual({
      current: 6,
      temporary: 0,
    });
    expect(adjustHitPoints(base({ current: 2, temporary: 0 }), 12, -5).hitPoints).toStrictEqual({
      current: 0,
      temporary: 0,
    });
    expect(adjustHitPoints(base({ current: 8, temporary: 3 }), 12, -3).hitPoints).toStrictEqual({
      current: 8,
      temporary: 0,
    });
  });

  test('typed values are held inside their limits', () => {
    const character = base({ current: 5, temporary: 2 });
    expect(withCurrentHitPoints(character, 12, 99).hitPoints).toStrictEqual({
      current: 12,
      temporary: 2,
    });
    expect(withCurrentHitPoints(character, 12, 0).hitPoints.current).toBe(0);
    expect(withCurrentHitPoints(character, 12, 12).hitPoints.current).toBe(12);
    expect(withTemporaryHitPoints(character, 5000).hitPoints).toStrictEqual({
      current: 5,
      temporary: MAX_TEMPORARY_HIT_POINTS,
    });
    expect(withTemporaryHitPoints(character, 0).hitPoints.temporary).toBe(0);
  });
});

describe('equipment and coins', () => {
  const character = fighterAt(1, 0, {
    equipment: [
      { itemId: 'chain-mail', quantity: 1, equipped: true },
      { itemId: 'plate-armor', quantity: 1, equipped: false },
      { itemId: 'shield', quantity: 1, equipped: true },
      { itemId: 'dice', quantity: 1, equipped: false },
    ],
  });

  test('quantities change and never go below one or past the stack limit', () => {
    expect(withQuantity(character, 'dice', 3).equipment.map((e) => e.quantity)).toStrictEqual([
      1, 1, 1, 3,
    ]);
    expect(withQuantity(character, 'dice', 0).equipment[3]?.quantity).toBe(1);
    expect(withQuantity(character, 'dice', 99999).equipment[3]?.quantity).toBe(MAX_STACK);
    expect(withQuantity(character, 'dice', MAX_STACK).equipment[3]?.quantity).toBe(MAX_STACK);
    expect(withQuantity(character, 'dice', 1).equipment[0]?.quantity).toBe(1);
  });

  test('a stack is put down whole, and taken back where it was', () => {
    const down = withoutItem(character, 'plate-armor');
    expect(down.equipment.map((e) => e.itemId)).toStrictEqual(['chain-mail', 'shield', 'dice']);
    const entry = { itemId: 'plate-armor', quantity: 1, equipped: false };
    expect(withRestoredItem(down, entry, 1).equipment).toStrictEqual(character.equipment);
    expect(withRestoredItem(down, entry, 0).equipment[0]).toStrictEqual(entry);
    expect(withRestoredItem(down, entry, 3).equipment[3]).toStrictEqual(entry);
  });

  test('taking back a stack the character holds again changes nothing', () => {
    const entry = { itemId: 'dice', quantity: 5, equipped: false };
    expect(withRestoredItem(character, entry, 0)).toBe(character);
  });

  test('adding an item starts a stack that is not worn, or grows the one held', () => {
    const added = withItem(character, 'rope', 2);
    expect(added.equipment[4]).toStrictEqual({ itemId: 'rope', quantity: 2, equipped: false });
    expect(added.equipment).toHaveLength(5);
    const grown = withItem(character, 'dice', 4);
    expect(grown.equipment).toHaveLength(4);
    expect(grown.equipment[3]).toStrictEqual({ itemId: 'dice', quantity: 5, equipped: false });
    expect(grown.equipment[0]?.quantity).toBe(1);
    expect(withItem(character, 'dice', MAX_STACK).equipment[3]?.quantity).toBe(MAX_STACK);
    expect(withItem(character, 'rope', 99999).equipment[4]?.quantity).toBe(MAX_STACK);
    expect(withItem(character, 'rope', 0).equipment[4]?.quantity).toBe(1);
  });

  test('wearing armor takes off the other armor but not the shield', () => {
    const worn = withEquipped(character, profile, 'plate-armor', true).equipment;
    expect(worn.map((e) => e.equipped)).toStrictEqual([false, true, true, false]);
  });

  test('wearing a shield takes off the other shield but not the armor', () => {
    const two = fighterAt(1, 0, {
      equipment: [
        { itemId: 'chain-mail', quantity: 1, equipped: true },
        { itemId: 'shield', quantity: 1, equipped: false },
      ],
    });
    expect(
      withEquipped(two, profile, 'shield', true).equipment.map((e) => e.equipped),
    ).toStrictEqual([true, true]);
  });

  test('coins are held between zero and the maximum', () => {
    const coins = fighterAt(1, 0, { coins: { gp: 5 } });
    expect(withCoins(coins, 'sp', 7).coins).toStrictEqual({ gp: 5, sp: 7 });
    expect(withCoins(coins, 'gp', -3).coins).toStrictEqual({ gp: 0 });
    expect(withCoins(coins, 'gp', 10 ** 9).coins).toStrictEqual({ gp: MAX_COINS });
  });
});

describe('texts', () => {
  test('rename and personality', () => {
    expect(renamed(fighterAt(1, 0), 'Zoe').name).toBe('Zoe');
    const written = withPersonality(fighterAt(1, 0), 'bonds', 'Mi hermana');
    expect(written.personality).toStrictEqual({
      traits: '',
      ideals: '',
      bonds: 'Mi hermana',
      flaws: '',
      relationships: '',
    });
    expect(withPersonality(written, 'flaws', 'Terca').personality).toStrictEqual({
      traits: '',
      ideals: '',
      bonds: 'Mi hermana',
      flaws: 'Terca',
      relationships: '',
    });
  });

  test('tidying trims the name and the texts, and drops an empty personality', () => {
    const messy = withPersonality(renamed(fighterAt(1, 0), '  Zoe  '), 'traits', '  Leal ');
    expect(tidied(messy).name).toBe('Zoe');
    expect(tidied(messy).personality).toStrictEqual({
      traits: 'Leal',
      ideals: '',
      bonds: '',
      flaws: '',
      relationships: '',
    });
    const padded = (['traits', 'ideals', 'bonds', 'flaws', 'relationships'] as const).reduce(
      (character, field) => withPersonality(character, field, ` ${field} `),
      fighterAt(1, 0),
    );
    expect(tidied(padded).personality).toStrictEqual({
      traits: 'traits',
      ideals: 'ideals',
      bonds: 'bonds',
      flaws: 'flaws',
      relationships: 'relationships',
    });
    expect(tidied(withPersonality(fighterAt(1, 0), 'traits', '   ')).personality).toBeNull();
    expect(tidied(fighterAt(1, 0)).personality).toBeNull();
  });

  test('notes are written, and trimmed when tidied', () => {
    const noted = withNotes(fighterAt(1, 0), '  El sótano tiene dos salidas.  ');
    expect(noted.notes).toBe('  El sótano tiene dos salidas.  ');
    expect(tidied(noted).notes).toBe('El sótano tiene dos salidas.');
  });

  test('notes that are too long cannot be saved', () => {
    expect(editIssues(withNotes(fighterAt(1, 0), 'x'.repeat(4000)))).toStrictEqual([]);
    expect(editIssues(withNotes(fighterAt(1, 0), ` ${'x'.repeat(4000)} `))).toStrictEqual([]);
    expect(editIssues(withNotes(fighterAt(1, 0), 'x'.repeat(4001)))).toStrictEqual([
      { code: 'notes-too-long', subject: 'notes', severity: 'error' },
    ]);
  });

  test('issues name what cannot be saved', () => {
    expect(editIssues(fighterAt(1, 0))).toStrictEqual([]);
    expect(editIssues(renamed(fighterAt(1, 0), '   '))).toStrictEqual([
      { code: 'name-missing', subject: 'name', severity: 'error' },
    ]);
    expect(editIssues(renamed(fighterAt(1, 0), 'x'.repeat(60)))).toStrictEqual([]);
    expect(editIssues(renamed(fighterAt(1, 0), 'x'.repeat(61)))).toStrictEqual([
      { code: 'name-too-long', subject: 'name', severity: 'error' },
    ]);
    expect(editIssues(withPersonality(fighterAt(1, 0), 'ideals', 'x'.repeat(600)))).toStrictEqual(
      [],
    );
    expect(editIssues(withPersonality(fighterAt(1, 0), 'ideals', 'x'.repeat(601)))).toStrictEqual([
      { code: 'personality-too-long', subject: 'ideals', severity: 'error' },
    ]);
  });
});

describe('experience', () => {
  test('grows by the amount and never past the last level', () => {
    expect(withExperience(fighterAt(1, 100), profile, 250).xp).toBe(350);
    expect(withExperience(fighterAt(1, 100), profile, 0).xp).toBe(100);
    expect(withExperience(fighterAt(1, 100), profile, -50).xp).toBe(100);
    const top = Math.max(...profile.xpByLevel);
    expect(withExperience(fighterAt(1, top - 1), profile, 10).xp).toBe(top);
  });
});

describe('things of the story', () => {
  const bare = fighterAt(1, 0);

  test('are added to those of the same name, up to a full stack', () => {
    const one = withKeepsake(withKeepsake(bare, 'Llave', 1), 'Reloj', 2);
    expect(one.keepsakes).toStrictEqual([
      { name: 'Llave', quantity: 1 },
      { name: 'Reloj', quantity: 2 },
    ]);
    expect(withKeepsake(one, 'Reloj', 3).keepsakes).toStrictEqual([
      { name: 'Llave', quantity: 1 },
      { name: 'Reloj', quantity: 5 },
    ]);
    expect(withKeepsake(one, 'Llave', MAX_STACK).keepsakes?.[0]?.quantity).toBe(MAX_STACK);
    expect(withKeepsake(bare, 'Moneda', MAX_STACK + 1).keepsakes?.[0]?.quantity).toBe(MAX_STACK);
  });

  test('are put down by name, and a sheet with none has no list', () => {
    const two = withKeepsake(withKeepsake(bare, 'Llave', 1), 'Reloj', 2);
    expect(withoutKeepsake(two, 'Llave').keepsakes).toStrictEqual([{ name: 'Reloj', quantity: 2 }]);
    expect(withoutKeepsake(withKeepsake(bare, 'Llave', 1), 'Llave')).toStrictEqual(bare);
    expect(withoutKeepsake(bare, 'Llave')).toStrictEqual(bare);
  });

  test('fill the bag, which then takes only more of the same', () => {
    let full = bare;
    for (let n = 0; n < MAX_KEEPSAKES; n += 1) full = withKeepsake(full, `Cosa ${n}`, 1);
    expect(full.keepsakes).toHaveLength(MAX_KEEPSAKES);
    expect(withKeepsake(full, 'Otra', 1)).toBe(full);
    expect(withKeepsake(full, 'Cosa 0', 1).keepsakes?.[0]?.quantity).toBe(2);
  });
});
