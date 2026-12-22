import { expect, test } from 'vitest';
import type { CombatContent } from '../../../src/application/gamelog/combatEvents';
import {
  type Beat,
  FIGHT_MS,
  framesOf,
  LANDED_MS,
  PAUSE_MS,
  readingMs,
  type ShowcaseFrame,
  STEP_MS,
  stillOf,
} from '../../../src/application/showcase/script';
import { stageOf } from '../../../src/application/showcase/stage';
import { mover, pawn } from '../../domain/board/moveFixtures';

const DOOR = [
  { x: 1, y: 0 },
  { x: 2, y: 0 },
] as const;

const map = stageOf({
  width: 4,
  height: 1,
  rooms: [
    { x: 0, y: 0, width: 2, height: 1, material: 'wood' },
    { x: 2, y: 0, width: 2, height: 1, material: 'wood' },
  ],
  doors: [DOOR],
  ambience: [],
  props: [],
  lights: [],
  tokens: [mover(0, 0), pawn('rat', 3, 0), { ...pawn('spy', 1, 0), hidden: true }],
});

const play = (...beats: Beat[]) => framesOf({ id: 'test', name: 'Prueba', map, beats });
const only = (beat: Beat) => play(beat)[0] as ShowcaseFrame;
const ids = (frame: ShowcaseFrame | undefined) => frame?.map.tokens.map(({ id }) => id);
const says = (text: string) => ({ kind: 'master', text }) as const;
const speaks = (text: string) => ({ kind: 'voice', by: 'me', text }) as const;
const rolls = { kind: 'check', by: 'me', text: 'Tira', natural: 12, verdict: 'Acierta.' } as const;
const heal: CombatContent = {
  kind: 'combat_effect',
  what: 'heal',
  who: { tokenId: 'me', name: 'Aldara' },
};

test('shows only what the group sees, and more once a door opens', () => {
  const [before, after] = play({ line: says('Hola') }, { open: DOOR, line: says('Se abre') });
  expect(ids(before)).toEqual(['me']);
  expect([...(before?.fog.alpha ?? [])]).toEqual([0, 0, 255, 255]);
  expect(ids(after)).toEqual(['me', 'rat']);
  expect([...(after?.fog.alpha ?? [])]).toEqual([0, 0, 0, 0]);
});

test('shades every cell of a map with several rows', () => {
  const deep = stageOf({
    width: 2,
    height: 2,
    rooms: [{ x: 0, y: 0, width: 2, height: 1, material: 'wood' }],
    doors: [],
    ambience: [],
    props: [],
    lights: [],
    tokens: [mover(0, 0)],
  });
  const [frame] = framesOf({ id: 't', name: 'P', map: deep, beats: [{ line: says('Hola') }] });
  expect([...(frame?.fog.alpha ?? [])]).toEqual([0, 0, 255, 255]);
});

test('remembers what the group has seen after it turns away', () => {
  const frames = play(
    { open: DOOR, line: says('Entra') },
    { walk: { who: 'me', path: [{ x: 2, y: 0 }] }, line: says('Pasa') },
  );
  expect([...(frames.at(-1)?.fog.memory ?? [])]).toEqual([0, 0, 0, 0]);
  const closed = framesOf({
    id: 'test',
    name: 'Prueba',
    map,
    beats: [
      { line: says('Mira') },
      { walk: { who: 'me', path: [{ x: 2, y: 0 }] }, line: says('Al otro lado') },
    ],
  });
  expect([...(closed.at(-1)?.fog.memory ?? [])]).toEqual([1, 1, 0, 0]);
});

test('a hidden token is seen once it is revealed', () => {
  expect(ids(only({ line: says('Nada') }))).toEqual(['me']);
  expect(ids(only({ reveal: ['spy'], line: says('¡Un espía!') }))).toEqual(['me', 'spy']);
});

test('marks what is noticed once there, and from then on', () => {
  const found = {
    id: 'slab',
    kind: 'trap',
    cells: [{ x: 1, y: 0 }],
    anchor: { x: 1, y: 0 },
    sense: null,
  } as const;
  const wall = { ...found, id: 'wall', kind: 'secret' } as const;
  const frames = play(
    { walk: { who: 'me', path: [{ x: 1, y: 0 }] }, found, line: says('Una losa') },
    { found: wall, line: says('Una puerta') },
  );
  expect(frames.map(({ marks }) => marks)).toEqual([[], [found], [found, wall]]);
});

test('walks a cell at a time before the line is said', () => {
  const path = [
    { x: 1, y: 0 },
    { x: 0, y: 0 },
  ];
  const frames = play({ walk: { who: 'me', path }, line: speaks('Ya') });
  expect(frames.map((frame) => frame.map.tokens[0]?.x)).toEqual([1, 0, 0]);
  expect(frames.map(({ ms }) => ms)).toEqual([STEP_MS, STEP_MS, readingMs('Ya')]);
  expect(frames.map(({ voice }) => voice)).toEqual([null, null, speaks('Ya')]);
  expect(frames.every(({ fight }) => fight.length === 0)).toBe(true);
});

test('gives a fight the time to be seen, a long line the time to be read, and a pause to what only the game master tells', () => {
  const short = only({ line: speaks('Cura'), fight: [heal] });
  expect(short.fight).toEqual([heal]);
  expect(short.ms).toBe(FIGHT_MS);
  const long = 'a'.repeat(100);
  expect(only({ line: speaks(long), fight: [heal] }).ms).toBe(readingMs(long));
  expect(readingMs(long)).toBe(6000);
  expect(only({ line: { ...speaks('Oigo algo'), tag: long } }).ms).toBe(
    readingMs(`Oigo algo${long}`),
  );
  expect(only({ line: says(long) })).toMatchObject({ ms: PAUSE_MS, voice: null, roll: null });
});

test('throws the die first, and then lets the blow be seen', () => {
  const frames = play({ line: rolls, fight: [heal] });
  expect(frames).toMatchObject([
    { roll: rolls, voice: null, fight: [], ms: LANDED_MS },
    { roll: null, voice: null, fight: [heal], ms: FIGHT_MS },
  ]);
  expect(play({ line: rolls })).toHaveLength(1);
});

test('stands still on the last one that speaks', () => {
  expect(
    stillOf(play({ line: speaks('Uno') }, { line: speaks('Dos') }, { line: says('Fin') })),
  ).toBe(1);
});

test('takes away who falls after the blow, not before', () => {
  const [blow, next] = play(
    { reveal: ['spy'], line: says('Golpe'), fight: [heal], falls: 'spy' },
    { line: says('Silencio') },
  );
  expect(ids(blow)).toContain('spy');
  expect(ids(next)).toEqual(['me']);
});
