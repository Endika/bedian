import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  SPELL_IMAGE_TYPES,
  SPELL_IMAGES,
  SPELLS_WITH_OWN_IMAGE,
} from '../../../src/content/spells/images';

const { spells } = JSON.parse(readFileSync('src/content/srd-5.2/spells.json', 'utf-8')) as {
  spells: { id: string }[];
};

const filesIn = (folder: string) =>
  readdirSync(folder)
    .filter((file) => file.endsWith('.webp'))
    .map((file) => file.replace(/\.webp$/, ''))
    .sort();

test('every SRD spell has exactly one illustration type and nothing else is assigned', () => {
  const ids = spells.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(Object.keys(SPELL_IMAGES).sort()).toStrictEqual([...ids].sort());
});

test('every type is a known one, used by some spell', () => {
  const known: readonly string[] = SPELL_IMAGE_TYPES;
  expect(Object.values(SPELL_IMAGES).filter((type) => !known.includes(type))).toStrictEqual([]);
  const used = new Set(Object.values(SPELL_IMAGES));
  expect([...used].sort()).toStrictEqual([...SPELL_IMAGE_TYPES].sort());
});

test('every type has its file and every file is a type', () => {
  expect(
    SPELL_IMAGE_TYPES.filter((type) => !existsSync(`public/spells/${type}.webp`)),
  ).toStrictEqual([]);
  expect(filesIn('public/spells')).toStrictEqual([...SPELL_IMAGE_TYPES].sort());
});

test('every spell with an illustration of its own is of the SRD and has its file, and no file is left over', () => {
  const ids = spells.map(({ id }) => id);
  expect(SPELLS_WITH_OWN_IMAGE.filter((id) => !ids.includes(id))).toStrictEqual([]);
  expect(filesIn('public/spells/own')).toStrictEqual([...SPELLS_WITH_OWN_IMAGE].sort());
});

test.each([
  ['fireball', 'fuego'],
  ['lightning-bolt', 'rayo'],
  ['cure-wounds', 'curacion'],
  ['shield', 'proteccion'],
  ['web', 'inmovilizar'],
  ['hold-person', 'inmovilizar'],
  ['dimension-door', 'teletransporte'],
  ['speak-with-dead', 'nigromancia'],
  ['message', 'comunicacion'],
  ['detect-magic', 'detectar'],
  ['banishment', 'destierro'],
  ['darkness', 'oscuridad'],
  ['light', 'luz'],
  ['fear', 'miedo'],
  ['acid-splash', 'acido'],
  ['thunderwave', 'trueno'],
])('%s is illustrated as %s', (id, type) => {
  expect(SPELL_IMAGES[id]).toBe(type);
});
