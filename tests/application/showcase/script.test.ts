import { expect, test } from 'vitest';
import type { CombatContent } from '../../../src/application/gamelog/combatEvents';
import {
  type Beat,
  FIGHT_MS,
  framesOf,
  readingMs,
  type ShowcaseFrame,
  STEP_MS,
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
  props: [],
  lights: [],
  tokens: [mover(0, 0), pawn('rat', 3, 0), { ...pawn('spy', 1, 0), hidden: true }],
});

const play = (...beats: Beat[]) => framesOf({ id: 'test', name: 'Prueba', map, beats });
const only = (beat: Beat) => play(beat)[0] as ShowcaseFrame;
const ids = (frame: ShowcaseFrame | undefined) => frame?.map.tokens.map(({ id }) => id);
const says = (text: string) => ({ kind: 'master', text }) as const;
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

test('walks a cell at a time before the line is said', () => {
  const path = [
    { x: 1, y: 0 },
    { x: 0, y: 0 },
  ];
  const frames = play({ walk: { who: 'me', path }, line: says('Ya') });
  expect(frames.map((frame) => frame.map.tokens[0]?.x)).toEqual([1, 0, 0]);
  expect(frames.map(({ ms }) => ms)).toEqual([STEP_MS, STEP_MS, readingMs('Ya')]);
  expect(frames.map(({ lines }) => lines.length)).toEqual([0, 0, 1]);
  expect(frames.every(({ fight }) => fight.length === 0)).toBe(true);
});

test('keeps every line said, the oldest first', () => {
  expect(play({ line: says('Uno') }, { line: says('Dos') }).at(-1)?.lines).toEqual([
    says('Uno'),
    says('Dos'),
  ]);
});

test('gives a fight the time to be seen, and a long line the time to be read', () => {
  const short = only({ line: says('Cura'), fight: [heal] });
  expect(short.fight).toEqual([heal]);
  expect(short.ms).toBe(FIGHT_MS);
  const long = 'a'.repeat(100);
  expect(only({ line: says(long), fight: [heal] }).ms).toBe(readingMs(long));
  expect(readingMs(long)).toBe(6000);
});

test('takes away who falls after the blow, not before', () => {
  const [blow, next] = play(
    { reveal: ['spy'], line: says('Golpe'), fight: [heal], falls: 'spy' },
    { line: says('Silencio') },
  );
  expect(ids(blow)).toContain('spy');
  expect(ids(next)).toEqual(['me']);
});
