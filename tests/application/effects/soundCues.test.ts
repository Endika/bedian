import { describe, expect, test } from 'vitest';
import type {
  AreaPlan,
  AttackPlan,
  FallPlan,
  HealPlan,
  ShieldPlan,
  Weapon,
} from '../../../src/application/effects/effectPlan';
import type { EffectSettings } from '../../../src/application/effects/effectSettings';
import { dieSound, playAll, soundOf } from '../../../src/application/effects/soundCues';
import { createFakeSound } from '../../fakes/fakeSound';

const ON: EffectSettings = { volume: 0.8, muted: false, calm: false };

const plan = (over: Partial<AttackPlan> = {}): AttackPlan => ({
  kind: 'attack',
  tint: null,
  typeName: null,
  calm: false,
  weapon: 'arrow',
  origin: { x: 1, y: 1 },
  flight: null,
  target: { x: 6, y: 1 },
  verdict: 'hit',
  amount: 5,
  words: null,
  impactAt: 305,
  impactMs: 300,
  readMs: 800,
  length: 1105,
  gap: 555,
  ...over,
});

const cues = (sounds: ReturnType<typeof soundOf>) => sounds.map(({ cue }) => cue);

describe('the sounds of a scene when both ends are in view', () => {
  test('a shot sounds as it leaves and a blow as it lands, when the drawing shows them', () => {
    expect(soundOf(plan(), false, ON)).toStrictEqual([
      { cue: 'bow', gain: 0.8, at: 0 },
      { cue: 'blow', gain: 0.8, at: 305 },
    ]);
  });

  test.each<[Weapon, string | null]>([
    ['arrow', 'bow'],
    ['thrown', 'whistle'],
    ['bolt', 'magic'],
    ['slash', 'blade'],
    ['thrust', 'blade'],
    ['bash', null],
  ])('a %s launches with %s', (weapon, launch) => {
    const [first] = soundOf(plan({ weapon, impactAt: 200 }), false, ON);
    expect(first?.at === 0 ? first.cue : null).toBe(launch);
  });

  test('a blow that is a bash has only its impact', () => {
    expect(soundOf(plan({ weapon: 'bash', impactAt: 200 }), false, ON)).toStrictEqual([
      { cue: 'blow', gain: 0.8, at: 200 },
    ]);
  });

  test.each([
    ['hit', 'blow'],
    ['miss', 'miss'],
    ['crit', 'crit'],
  ] as const)('a %s lands with the %s', (verdict, cue) => {
    expect(soundOf(plan({ verdict }), false, ON).at(-1)).toStrictEqual({
      cue,
      gain: 0.8,
      at: 305,
    });
  });

  test('a blow that does not say how it went has no impact: the drawing shows no mark either', () => {
    expect(soundOf(plan({ verdict: null }), false, ON)).toStrictEqual([
      { cue: 'bow', gain: 0.8, at: 0 },
    ]);
  });

  test('the impact sounds when the drawing shows it, and not before', () => {
    expect(soundOf(plan({ impactAt: 450 }), false, ON).at(-1)?.at).toBe(450);
  });
});

describe('the scene in short', () => {
  test('sounds at 60 % of what it would, with no launch', () => {
    const [only, ...rest] = soundOf(plan(), true, ON);
    expect(rest).toStrictEqual([]);
    expect(only?.cue).toBe('blow');
    expect(only?.gain).toBeCloseTo(0.48);
  });

  test('keeps the launch of a shot whose target is not in view: it is all there is to hear', () => {
    const [only] = soundOf(plan({ target: null, verdict: null }), true, ON);
    expect(only?.cue).toBe('bow');
    expect(only?.gain).toBeCloseTo(0.24);
  });
});

describe('the calm version', () => {
  test('has no flight to hear, so only the result sounds, as the drawing shows it', () => {
    expect(soundOf(plan({ calm: true, impactAt: 0 }), false, ON)).toStrictEqual([
      { cue: 'blow', gain: 0.8, at: 0 },
    ]);
  });

  test('keeps the gesture of a creature whose target is not in view', () => {
    expect(
      soundOf(plan({ calm: true, impactAt: 0, target: null, verdict: null }), false, ON),
    ).toStrictEqual([{ cue: 'bow', gain: 0.4, at: 0 }]);
  });
});

describe('what the sound does not tell', () => {
  test('is half as loud when the attacker is not in view, and there is only the impact', () => {
    expect(soundOf(plan({ origin: null }), false, ON)).toStrictEqual([
      { cue: 'blow', gain: 0.4, at: 305 },
    ]);
  });

  test('is half as loud when the target is not in view, and there is only the launch', () => {
    expect(soundOf(plan({ target: null, verdict: null }), false, ON)).toStrictEqual([
      { cue: 'bow', gain: 0.4, at: 0 },
    ]);
  });

  test('has no launch for a creature that does not show one, and nothing then', () => {
    expect(soundOf(plan({ weapon: 'bash', target: null, verdict: null }), false, ON)).toStrictEqual(
      [],
    );
  });

  test('has only two levels: how far apart the two are changes nothing', () => {
    const near = plan({
      flight: {
        from: { x: 1, y: 1 },
        to: { x: 2, y: 1 },
        ms: 205,
        angle: 0,
        length: 1,
        exits: false,
      },
    });
    const far = plan({
      flight: {
        from: { x: 1, y: 1 },
        to: { x: 30, y: 9 },
        ms: 450,
        angle: 15,
        length: 30,
        exits: true,
      },
    });
    expect(soundOf(near, false, ON)).toStrictEqual(soundOf(far, false, ON));
  });

  test('is the same with the flight cut by fog as with it clear', () => {
    expect(soundOf(plan({ flight: null }), false, ON)).toStrictEqual(
      soundOf(
        plan({
          flight: {
            from: { x: 1, y: 1 },
            to: { x: 6, y: 1 },
            ms: 305,
            angle: 0,
            length: 5,
            exits: false,
          },
        }),
        false,
        ON,
      ),
    );
  });
});

describe('the settings of the person', () => {
  test('muted, nothing sounds', () => {
    expect(soundOf(plan(), false, { ...ON, muted: true })).toStrictEqual([]);
  });

  test('at volume zero, nothing sounds', () => {
    expect(soundOf(plan(), false, { ...ON, volume: 0 })).toStrictEqual([]);
  });

  test('the volume is the gain of a whole sound', () => {
    expect(soundOf(plan(), false, { ...ON, volume: 0.1 }).map(({ gain }) => gain)).toStrictEqual([
      0.1, 0.1,
    ]);
  });

  test('the calm choice is not the business of the sound: only the plan says it', () => {
    expect(cues(soundOf(plan(), false, { ...ON, calm: true }))).toStrictEqual(['bow', 'blow']);
  });
});

const timing = {
  calm: false,
  impactAt: 0,
  impactMs: 300,
  readMs: 800,
  length: 800,
  gap: 340,
};

const area = (over: Partial<AreaPlan> = {}): AreaPlan => ({
  ...timing,
  kind: 'area',
  tint: 'fire',
  typeName: 'fuego',
  origin: { x: 1, y: 1 },
  flight: null,
  blast: { kind: 'disc', centre: { x: 6, y: 3 }, radius: 2 },
  tag: { at: { x: 6, y: 6 }, above: false, within: 12 },
  landings: [],
  impactAt: 305,
  ...over,
});

describe('the sounds of an area', () => {
  test('a shot of fire is a launch and a fire where it lands', () => {
    expect(soundOf(area(), false, ON)).toStrictEqual([
      { cue: 'fire', gain: 0.8, at: 305 },
      { cue: 'magic', gain: 0.8, at: 0 },
    ]);
  });

  test('another type lands as a blow', () => {
    expect(cues(soundOf(area({ tint: 'cold' }), false, ON))).toStrictEqual(['blow', 'magic']);
    expect(cues(soundOf(area({ tint: null }), false, ON))).toStrictEqual(['blow', 'magic']);
  });

  test('from a creature that is not in view is only the landing, at half the volume', () => {
    expect(soundOf(area({ origin: null, impactAt: 0 }), false, ON)).toStrictEqual([
      { cue: 'fire', gain: 0.4, at: 0 },
    ]);
  });

  test('in short, or calm, has no launch: the drawing has none', () => {
    expect(soundOf(area(), true, ON).map(({ cue, gain }) => [cue, gain.toFixed(2)])).toStrictEqual([
      ['fire', '0.48'],
    ]);
    expect(cues(soundOf(area({ calm: true, impactAt: 0 }), false, ON))).toStrictEqual(['fire']);
  });

  test('is silent when muted or at volume zero', () => {
    expect(soundOf(area(), false, { ...ON, muted: true })).toStrictEqual([]);
    expect(soundOf(area(), false, { ...ON, volume: 0 })).toStrictEqual([]);
  });
});

describe('the sounds of a heal, a saving throw that is passed and a fall', () => {
  const heal: HealPlan = { ...timing, kind: 'heal', at: { x: 1, y: 1 }, amount: 5 };
  const shield: ShieldPlan = { ...timing, kind: 'shield', at: { x: 1, y: 1 }, words: 'Supera' };
  const fall: FallPlan = { ...timing, kind: 'fall', at: { x: 1, y: 1 }, size: 1 };

  test.each([
    [heal, 'heal'],
    [shield, 'shield'],
    [fall, 'fall'],
  ] as const)('%#: one sound, when the drawing starts, at the whole volume', (plan, cue) => {
    expect(soundOf(plan, false, ON)).toStrictEqual([{ cue, gain: 0.8, at: 0 }]);
    expect(soundOf({ ...plan, impactAt: 90 }, false, ON)).toStrictEqual([
      { cue, gain: 0.8, at: 90 },
    ]);
  });

  test.each([heal, shield, fall])('%#: lower in short, and none when muted', (plan) => {
    expect(soundOf(plan, true, ON)[0]?.gain).toBeCloseTo(0.48);
    expect(soundOf(plan, false, { ...ON, muted: true })).toStrictEqual([]);
    expect(soundOf(plan, false, { ...ON, volume: 0 })).toStrictEqual([]);
  });
});

describe('the sound of a die', () => {
  test('a natural 20 of a d20 sounds as a critical hit, at the volume of the person', () => {
    expect(dieSound(20, 20, ON)).toStrictEqual([{ cue: 'crit', gain: 0.8, at: 0 }]);
  });

  test('a natural 1 of a d20 sounds as a fumble', () => {
    expect(dieSound(20, 1, ON)).toStrictEqual([{ cue: 'fumble', gain: 0.8, at: 0 }]);
  });

  test.each([2, 10, 19])('a %s of a d20 has none', (face) => {
    expect(dieSound(20, face, ON)).toStrictEqual([]);
  });

  test.each([1, 20])('a %s of another die has none', (face) => {
    expect(dieSound(6, face, ON)).toStrictEqual([]);
    expect(dieSound(100, face, ON)).toStrictEqual([]);
  });

  test('has none when muted or at volume zero', () => {
    expect(dieSound(20, 20, { ...ON, muted: true })).toStrictEqual([]);
    expect(dieSound(20, 1, { ...ON, muted: true })).toStrictEqual([]);
    expect(dieSound(20, 20, { ...ON, volume: 0 })).toStrictEqual([]);
    expect(dieSound(20, 1, { ...ON, volume: 0 })).toStrictEqual([]);
  });
});

describe('playing them', () => {
  test('asks the player for each, in order, with its delay', () => {
    const sound = createFakeSound();
    playAll(sound, [
      { cue: 'bow', gain: 0.5, at: 0 },
      { cue: 'blow', gain: 0.25, at: 305 },
    ]);
    expect(sound.played).toStrictEqual([
      { cue: 'bow', gain: 0.5, delayMs: 0 },
      { cue: 'blow', gain: 0.25, delayMs: 305 },
    ]);
  });

  test('asks for nothing when there is nothing', () => {
    const sound = createFakeSound();
    playAll(sound, []);
    expect(sound.played).toStrictEqual([]);
  });
});
