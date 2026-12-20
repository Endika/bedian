import { describe, expect, test } from 'vitest';
import {
  type Claims,
  claimsOf,
  fateOf,
  fightOn,
  type Standing,
  showsNatural,
} from '../../../src/application/effects/combatDice';
import { rollMessage, sealedMessage } from '../../ui/dice/fixtures';
import { aria, attack, effect, goblin, marker, said } from './lines';

const die = (value: number, discarded = false, sides = 20) => ({
  term: 0,
  sides,
  value,
  discarded,
});

const result = (...dice: ReturnType<typeof die>[]) => ({
  dice,
  total: 20,
  success: null,
  hit: null,
});

const fresh = (...seqs: number[]) => new Set(seqs);

const NO_CLAIMS = claimsOf([], new Set(), false);

describe('what the lines claim', () => {
  test('an attack names its roll, whose die is the one of who attacks and the number it landed on', () => {
    const claims = claimsOf([attack({ rollId: 'r', natural: 14 }, { seq: 3 })], fresh(3), false);
    expect(claims.attacks.get('r')).toEqual({
      fresh: true,
      die: { tokenId: aria.tokenId, natural: 14 },
    });
  });

  test('a line that did not come while the person looked is not fresh', () => {
    const claims = claimsOf([attack({ rollId: 'r', natural: 14 }, { seq: 3 })], fresh(4), false);
    expect(claims.attacks.get('r')?.fresh).toBe(false);
  });

  test('a line that does not name who attacks, or the number, allows no die but still claims the roll', () => {
    const claims = claimsOf(
      [
        attack({ rollId: 'hidden', natural: 14, who: null }, { seq: 1 }),
        attack({ rollId: 'bare' }, { seq: 2 }),
      ],
      fresh(1, 2),
      false,
    );
    expect(claims.attacks.get('hidden')).toEqual({ fresh: true, die: null });
    expect(claims.attacks.get('bare')).toEqual({ fresh: true, die: null });
  });

  test('the roll of damage is claimed, and no other line claims anything', () => {
    const claims = claimsOf(
      [
        attack(
          { damage: { rollId: 'd', spec: '1d6', total: 4, damageTypeId: 'slashing' } },
          { seq: 1 },
        ),
        attack({ rollId: 'plain' }, { seq: 2 }),
        effect({}, { seq: 3 }),
        said({ seq: 4 }),
        { ...attack({}, { seq: 5 }), content: { ...attack().content, what: 'save', rollId: 's' } },
        {
          ...effect({}, { seq: 6 }),
          content: { ...effect().content, what: 'attack', rollId: 'e' },
        },
      ] as never,
      fresh(1, 2, 3, 4, 5, 6),
      false,
    );
    expect([...claims.damage]).toEqual(['d']);
    expect([...claims.attacks.keys()]).toEqual(['roll-1', 'plain']);
  });

  test('a line for the master is read only from the master place, whatever its twin', () => {
    const lines = [
      attack({ rollId: 'm', natural: 9 }, { seq: 1, visibility: 'gm' }),
      attack({ rollId: 'g', natural: 9, twin: 't' }, { seq: 2, visibility: 'gm' }),
      attack({ rollId: 'p', natural: 9, twin: 't', who: null }, { seq: 3 }),
    ];
    const party = claimsOf(lines, fresh(1, 2, 3), false);
    expect([...party.attacks.keys()]).toEqual(['p']);
    const master = claimsOf(lines, fresh(1, 2, 3), true);
    expect([...master.attacks.keys()]).toEqual(['m', 'g']);
  });
});

describe('whether a fight is on', () => {
  const step = (step: 'start' | 'round' | 'turn' | 'end', seq: number) => {
    const line = marker({ seq });
    return { ...line, content: { ...line.content, step } } as never;
  };

  test('is not before its first marker, nor with only other lines', () => {
    expect(fightOn([])).toBe(false);
    expect(fightOn([said({ seq: 1 }), attack({}, { seq: 2 })])).toBe(false);
  });

  test('is from its start until its end, by the newest marker', () => {
    expect(fightOn([step('start', 1)])).toBe(true);
    expect(
      fightOn([step('start', 1), said({ seq: 2 }), step('turn', 3), attack({}, { seq: 4 })]),
    ).toBe(true);
    expect(fightOn([step('start', 1), step('end', 2)])).toBe(false);
    expect(fightOn([step('start', 1), step('end', 2), step('start', 3)])).toBe(true);
  });
});

describe('a roll against its line', () => {
  test('lands on the number the line says: a d20, or the better of two', () => {
    expect(showsNatural(result(die(14)), 14)).toBe(true);
    expect(showsNatural(result(die(14)), 13)).toBe(false);
    expect(showsNatural(result(die(7, true), die(15)), 15)).toBe(true);
    expect(showsNatural(result(die(7, true), die(15)), 7)).toBe(false);
  });

  test('is a d20 and nothing else', () => {
    expect(showsNatural(result(die(14, false, 12)), 14)).toBe(false);
    expect(showsNatural(result(), 14)).toBe(false);
  });
});

const standing = (over: Partial<Standing> = {}): Standing => ({
  userId: 'me',
  isGm: false,
  fighting: false,
  expired: false,
  crowded: false,
  ...over,
});

const claimed = (over: Partial<{ fresh: boolean; natural: number | null }> = {}): Claims => {
  const { fresh: isFresh = true, natural = 14 } = over;
  return {
    attacks: new Map([
      [
        'roll-1',
        {
          fresh: isFresh,
          die: natural === null ? null : { tokenId: goblin.tokenId, natural },
        },
      ],
    ]),
    damage: new Set(['dmg']),
  };
};

describe('the fate of a roll', () => {
  test('the d20 of an attack is thrown for whoever reads the line, the signer included', () => {
    const roll = rollMessage({ actorId: 'gm-1' });
    const fate = { kind: 'die', die: { tokenId: goblin.tokenId, natural: 14 } };
    expect(fateOf(roll, claimed(), standing())).toEqual(fate);
    expect(fateOf({ ...roll, actorId: 'me' }, claimed(), standing())).toEqual(fate);
  });

  test('is not thrown when the line did not come while the person looked', () => {
    expect(fateOf(rollMessage(), claimed({ fresh: false }), standing())).toEqual({ kind: 'log' });
  });

  test('is not thrown when the line names nobody, or does not say the number', () => {
    expect(fateOf(rollMessage(), claimed({ natural: null }), standing())).toEqual({ kind: 'log' });
  });

  test('is not thrown when the roll says another number than the line', () => {
    expect(fateOf(rollMessage(), claimed({ natural: 15 }), standing())).toEqual({ kind: 'log' });
  });

  test('goes without a die when another scene waits', () => {
    expect(fateOf(rollMessage(), claimed(), standing({ crowded: true }))).toEqual({ kind: 'log' });
  });

  test('a sealed roll is thrown only for the one who may read it', () => {
    const sealed = sealedMessage({ actorId: 'gm-1' });
    expect(fateOf(sealed, claimed(), standing())).toEqual({ kind: 'log' });
    expect(fateOf(sealed, claimed(), standing({ isGm: true }))).toEqual({
      kind: 'die',
      die: { tokenId: goblin.tokenId, natural: 14 },
    });
  });

  test('the roll of damage is never thrown, whether or not its attack is fresh', () => {
    const roll = rollMessage({ id: 'dmg' });
    expect(fateOf(roll, claimed(), standing({ fighting: true }))).toEqual({ kind: 'log' });
    expect(fateOf(roll, claimed({ fresh: false }), standing())).toEqual({ kind: 'log' });
  });

  test('a roll no line claims waits for its line during a fight, until the time is up', () => {
    const roll = rollMessage({ actorId: 'gm-1' });
    expect(fateOf(roll, NO_CLAIMS, standing({ fighting: true }))).toEqual({ kind: 'wait' });
    expect(fateOf(roll, NO_CLAIMS, standing({ fighting: true, expired: true }))).toEqual({
      kind: 'free',
    });
  });

  test('outside a fight a roll of others is thrown at once, and one of oneself is only logged', () => {
    expect(fateOf(rollMessage({ actorId: 'gm-1' }), NO_CLAIMS, standing())).toEqual({
      kind: 'free',
    });
    expect(fateOf(rollMessage({ actorId: 'me' }), NO_CLAIMS, standing())).toEqual({ kind: 'log' });
    expect(
      fateOf(
        rollMessage({ actorId: 'me' }),
        NO_CLAIMS,
        standing({ fighting: true, expired: true }),
      ),
    ).toEqual({ kind: 'log' });
  });
});
