import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { faceKey, stockAddress } from '../../../src/application/assets/portraitFace';
import { scenesOf } from '../../../src/application/effects/scenes';
import { SHOWCASE } from '../../../src/application/showcase/scenes';
import { framesOf, type Scene } from '../../../src/application/showcase/script';
import { areaCells, cellOfCode } from '../../../src/domain/board/areaCells';
import { propCells } from '../../../src/domain/board/props';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';
import { clearLine } from '../../../src/server/combat/reach';

const illustrations = createContentIllustrations();

const walksOf = ({ map, beats }: Scene) => {
  const at = new Map(map.tokens.map(({ id, x, y }) => [id, { x, y }]));
  return beats.flatMap(({ walk }) => {
    if (!walk) return [];
    const from = at.get(walk.who) as { x: number; y: number };
    const cells = [from, ...walk.path];
    at.set(walk.who, cells.at(-1) as { x: number; y: number });
    return [cells];
  });
};

test.each(SHOWCASE)('$id: every token is drawn with a picture that exists', ({ map }) => {
  for (const token of map.tokens) {
    const address = stockAddress(faceKey(token) as string, illustrations) as string;
    expect(existsSync(`public${address.replace('/bedian', '')}`), address).toBe(true);
  }
});

test.each(SHOWCASE)('$id: nobody jumps a cell', (scene) => {
  for (const cells of walksOf(scene)) {
    cells.slice(1).forEach((cell, index) => {
      const before = cells[index] as { x: number; y: number };
      expect(Math.max(Math.abs(cell.x - before.x), Math.abs(cell.y - before.y))).toBe(1);
    });
  }
});

test.each(SHOWCASE)(
  '$id: nobody shares a cell when a line is said, nor stands on furniture',
  (scene) => {
    for (const { map } of framesOf(scene).filter(({ ms }) => ms > 300)) {
      const taken = map.tokens.map(({ x, y }) => `${x},${y}`);
      expect(new Set(taken).size).toBe(taken.length);
      const furniture = new Set(
        (map.props ?? []).flatMap(propCells).map((cell) => `${cell.x},${cell.y}`),
      );
      expect(taken.filter((cell) => furniture.has(cell))).toEqual([]);
    }
  },
);

test.each(SHOWCASE)('$id: who speaks or rolls is on the board at that moment', (scene) => {
  for (const { map, voice, roll } of framesOf(scene)) {
    const who = voice?.by ?? roll?.by;
    if (who !== undefined) expect(map.tokens.map(({ id }) => id)).toContain(who);
  }
});

const toldIn = (scene: Scene) =>
  framesOf(scene)
    .filter(({ fight }) => fight.length > 0)
    .map(({ fight }) =>
      scenesOf(
        fight.map((content, index) => ({
          seq: index + 1,
          actor: { kind: 'ai_gm' },
          visibility: 'all',
          createdAt: '',
          content,
        })),
        true,
      ),
    );

test('the fight is read as the scenes of the board: a critical, a hit, a cure and a last blow', () => {
  const told = toldIn(SHOWCASE[0] as Scene).map((scenes) =>
    scenes.map((scene) =>
      scene.kind === 'attack' ? `${scene.kind} ${scene.verdict}` : scene.kind,
    ),
  );
  expect(told).toEqual([['attack crit', 'fall'], ['attack hit'], ['heal'], ['attack hit', 'fall']]);
});

test('the trap of the chest is a blaze over it that burns who opens it', () => {
  const cellar = SHOWCASE[1] as Scene;
  const [[blaze] = []] = toldIn(cellar);
  if (blaze?.kind !== 'area') throw new Error('no blaze');
  expect(blaze.damageTypeId).toBe('fire');
  expect(blaze.hits).toEqual([{ who: { tokenId: 'toren', name: 'Toren' }, amount: 4 }]);
  const burnt = (blaze.cells ?? []).map(cellOfCode);
  const chest = cellar.map.props?.find(({ propId }) => propId === 'chest');
  const toren = framesOf(cellar)
    .at(-1)
    ?.map.tokens.find(({ id }) => id === 'toren');
  for (const { x, y } of [chest, toren] as { x: number; y: number }[]) {
    expect(burnt).toContainEqual({ x, y });
  }
  const { map } = cellar;
  const sphere = { shape: 'sphere', x: chest?.x ?? 0, y: chest?.y ?? 0, feet: 10 } as const;
  const from = { x: sphere.x, y: sphere.y, size: 1 };
  const inTheOpen = (code: number) => clearLine(map, from, { ...cellOfCode(code), size: 1 });
  expect(blaze.cells).toEqual(areaCells(sphere, map).filter(inTheOpen));
});

test.each(SHOWCASE)(
  '$id: each roll lands on the face its line tells, and says what it comes to',
  (scene) => {
    const rolls = framesOf(scene).flatMap(({ roll }) => (roll ? [roll] : []));
    expect(rolls.length).toBeGreaterThan(0);
    for (const { natural, text, tag } of rolls) {
      if (natural === 20) {
        expect(text).toContain('20 natural');
        expect(tag).toBeUndefined();
        continue;
      }
      const [, bonus, total] = tag?.match(/^\d+ \+ (\d+) = (\d+) · \S+$/) ?? [];
      expect(natural + Number(bonus)).toBe(Number(total));
      expect(text).toContain(`d20 (${natural}) + ${bonus} = ${total} contra`);
    }
  },
);

test.each(SHOWCASE)('$id: what passes without a roll is told with its score', ({ beats }) => {
  for (const { line } of beats) {
    if (line.kind === 'voice' && line.tag !== undefined) {
      expect(line.tag).toMatch(/^Percepción pasiva \d+ · (Sin tirar|Lo oye sin tirar|No lo nota)$/);
    }
  }
});

test('what is noticed is not under anybody when it is told', () => {
  for (const { marks, map } of framesOf(SHOWCASE[2] as Scene).filter(({ ms }) => ms > 300)) {
    const taken = map.tokens.map(({ x, y }) => `${x},${y}`);
    expect(
      taken.filter((cell) => marks.some(({ anchor: { x, y } }) => cell === `${x},${y}`)),
    ).toEqual([]);
  }
});
