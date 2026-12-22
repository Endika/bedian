import { describe, expect, test } from 'vitest';
import type { ViewAnswer } from '../../../../src/application/board/BoardGateway';
import { buildScene } from '../../../../src/application/board/table/boardScene';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import type { BoardToken } from '../../../../src/domain/board/BoardToken';
import { emptyFog } from '../../../../src/domain/board/fog/FogMemory';
import type { GridMap, Light } from '../../../../src/domain/board/GridMap';
import { openMap, withWall } from '../../../domain/board/moveFixtures';
import { placed } from '../../../domain/board/propFixtures';
import { boardToken } from '../../../server/board/boardFixtures';

const ME = 'u1';

const lamp = (id: string, x: number, y: number): Light => ({
  id,
  x,
  y,
  brightFeet: 20,
  dimFeet: 10,
  color: '#ffcc66',
  flicker: 'torch',
  tokenId: null,
});

/** An 8 by 8 map cut in two by a wall between rows 3 and 4. */
function cutMap(over: Partial<GridMap> = {}): GridMap {
  let map = openMap(8, 8);
  for (let x = 0; x < 8; x++) map = withWall(map, { x, y: 3 }, { x, y: 4 });
  return { ...map, ...over };
}

const party = (over: Partial<BoardToken> = {}) =>
  boardToken({ id: 'p1', ownerId: ME, x: 1, y: 1, label: 'Aldara', ...over });
const foe = (id: string, x: number, y: number) =>
  boardToken({ id, side: 'foe', ownerId: null, x, y, label: id, visibleToParty: true });
const townsperson = (id: string, x: number, y: number) =>
  boardToken({ id, side: 'ambient', ambientScript: 'guard', ownerId: null, x, y, label: id });
const scenery = (id: string, x: number, y: number) =>
  boardToken({ id, side: 'ambient', ownerId: null, x, y, label: id });

function view(
  tokens: BoardToken[],
  map: GridMap = cutMap({ lights: [lamp('near', 2, 1)] }),
  explored: number[] = [],
): ViewAnswer {
  const fog = emptyFog(8, 8);
  const bits = Uint8Array.from(fog.bits);
  for (const index of explored)
    bits[index >> 3] = (bits[index >> 3] as number) | (1 << (index & 7));
  const viewers = tokens
    .filter((token) => token.side === 'party' && token.copyOf === null)
    .map((token) => token.id);
  return { version: 3, viewer: 'party', map, fog: { ...fog, bits }, tokens, viewers };
}

const at = (x: number, y: number) => y * 8 + x;

describe('a map in dim light', () => {
  test('is seen as far as the sight goes, with no lights at all', () => {
    const map = cutMap({ ambientLight: 'dim', lights: [] });
    const scene = buildScene(view([party()], map), 'Cripta', ME);
    const clear = Array.from(scene.fog?.alpha ?? [], (alpha) => alpha === 0);
    expect(clear.slice(0, 32).every(Boolean)).toBe(true);
    expect(clear.slice(32).some(Boolean)).toBe(false);
  });
});

describe('a map without fog', () => {
  const sceneWithoutFog = () =>
    buildScene(view([party(), foe('orc', 6, 6)], cutMap({ fog: false })), 'Cripta', ME);

  test('has no shade and shows every token the server sent', () => {
    expect(sceneWithoutFog().fog).toBeNull();
    expect(sceneWithoutFog().map.tokens.map((token) => token.id)).toStrictEqual(['p1', 'orc']);
  });

  test('keeps the tokens as the renderer reads them', () => {
    expect(sceneWithoutFog().map.tokens[0]).toMatchObject({
      id: 'p1',
      kind: 'player',
      side: 'party',
      x: 1,
      y: 1,
      label: 'Aldara',
      ownerId: ME,
    });
  });

  test('says so in the summary', () => {
    expect(sceneWithoutFog().summary).toContain('Niebla desactivada.');
  });
});

describe('the fog of a map', () => {
  const scene = buildScene(
    view([party()], cutMap({ lights: [lamp('near', 2, 1)] }), [at(6, 6)]),
    'Cripta',
    ME,
  );
  const alpha = (x: number, y: number) => scene.fog?.alpha[at(x, y)];

  test('has the size of the map', () => {
    expect(scene.fog?.width).toBe(8);
    expect(scene.fog?.height).toBe(8);
    expect(scene.fog?.alpha.length).toBe(64);
  });

  test('is clear where the party sees, remembered where it has been and black elsewhere', () => {
    expect(alpha(1, 1)).toBe(0);
    expect(alpha(2, 2)).toBe(0);
    expect(alpha(6, 6)).toBe(90);
    expect(alpha(7, 7)).toBe(255);
  });

  test('is black beyond the wall, even right under it', () => {
    expect(alpha(2, 5)).toBe(255);
    expect(alpha(0, 4)).toBe(255);
  });
});

describe('a map in the dark', () => {
  const dark = cutMap({ ambientLight: 'dark', lights: [] });
  const alphaAt = (darkvisionFeet: number, x: number, y: number) =>
    buildScene(view([party({ darkvisionFeet })], dark), 'Cripta', ME).fog?.alpha[at(x, y)];

  test('a party without darkvision sees only what is next to it', () => {
    expect(alphaAt(0, 3, 1)).toBe(0);
    expect(alphaAt(0, 4, 1)).toBe(255);
  });

  test('a token that sees in the dark clears the cells within its reach, and not beyond', () => {
    expect(alphaAt(15, 3, 1)).toBe(0);
    expect(alphaAt(15, 4, 1)).toBe(0);
    expect(alphaAt(15, 6, 1)).toBe(255);
  });
});

describe('the fog of a cell in the clear that nothing lights', () => {
  test('stays black: sight alone is not enough', () => {
    const small = { ...lamp('near', 2, 1), brightFeet: 5, dimFeet: 5 };
    const scene = buildScene(view([party()], cutMap({ lights: [small] })), 'Cripta', ME);
    expect(scene.fog?.alpha[at(7, 0)]).toBe(255);
    expect(scene.fog?.alpha[at(2, 1)]).toBe(0);
  });
});

describe('the tokens left once what is out of sight is taken away', () => {
  const ids = (scene: ReturnType<typeof buildScene>) => scene.map.tokens.map((token) => token.id);
  const lit = cutMap({ lights: [lamp('near', 2, 1), lamp('far', 4, 5)] });

  test('a foe in sight stays and one behind the wall goes', () => {
    const scene = buildScene(
      view([party(), foe('near-orc', 3, 2), foe('far-orc', 4, 5)], lit),
      'Cripta',
      ME,
    );
    expect(ids(scene)).toStrictEqual(['p1', 'near-orc']);
  });

  test('a foe on a cell that was explored but is not seen now goes', () => {
    const scene = buildScene(view([party(), foe('ghost', 6, 6)], lit, [at(6, 6)]), 'Cripta', ME);
    expect(ids(scene)).toStrictEqual(['p1']);
  });

  test('scenery stays where it was explored and goes where it was not', () => {
    const scene = buildScene(
      view([party(), scenery('urn', 6, 6), scenery('chest', 7, 7)], lit, [at(6, 6)]),
      'Cripta',
      ME,
    );
    expect(ids(scene)).toStrictEqual(['p1', 'urn']);
  });

  test('a townsperson in sight stays, and one behind the wall or only remembered goes', () => {
    const scene = buildScene(
      view(
        [party(), townsperson('near', 3, 1), townsperson('far', 4, 5), townsperson('old', 6, 6)],
        lit,
        [at(6, 6)],
      ),
      'Cripta',
      ME,
    );
    expect(ids(scene)).toStrictEqual(['p1', 'near']);
  });

  test('scenery in sight stays', () => {
    expect(ids(buildScene(view([party(), scenery('urn', 3, 1)], lit), 'Cripta', ME))).toStrictEqual(
      ['p1', 'urn'],
    );
  });

  test('the party is always shown, even in the dark', () => {
    const scene = buildScene(view([party({ x: 6, y: 6 }), foe('o', 1, 6)], cutMap()), 'Cripta', ME);
    expect(ids(scene)).toStrictEqual(['p1']);
    const near = buildScene(view([party({ x: 6, y: 6 }), foe('o', 7, 7)], cutMap()), 'Cripta', ME);
    expect(ids(near)).toStrictEqual(['p1', 'o']);
  });

  test('a big foe is shown when any cell of its space is in sight', () => {
    const big = boardToken({
      id: 'ogre',
      side: 'foe',
      ownerId: null,
      x: 3,
      y: 3,
      size: 2,
      category: 'large',
      label: 'Ogro',
      visibleToParty: true,
    });
    expect(ids(buildScene(view([party(), big], lit), 'Cripta', ME))).toStrictEqual(['p1', 'ogre']);
  });
});

describe('the lights', () => {
  test('one the party sees stays, and one it does not goes', () => {
    const map = cutMap({ lights: [lamp('near', 2, 1), lamp('far', 4, 5)] });
    const scene = buildScene(view([party()], map), 'Cripta', ME);
    expect(scene.map.lights.map((light) => light.id)).toStrictEqual(['near']);
  });

  test('one in a room the party only remembers goes', () => {
    const map = cutMap({ lights: [lamp('far', 4, 5)] });
    const scene = buildScene(view([party()], map, [at(4, 5)]), 'Cripta', ME);
    expect(scene.map.lights).toStrictEqual([]);
  });

  test('one out of sight stays when it lights a cell the party sees, as a lamp seen through a door', () => {
    const map = withWall(
      { ...openMap(8, 8), lights: [lamp('round', 6, 0)] },
      { x: 3, y: 0 },
      { x: 4, y: 0 },
    );
    const scene = buildScene(view([party({ x: 0, y: 0 })], map), 'Cripta', ME);
    expect(scene.fog?.alpha[6]).toBe(255);
    expect(scene.map.lights.map((light) => light.id)).toStrictEqual(['round']);
  });

  test('the ambient light does not make one that lights nothing the party sees show', () => {
    const map = cutMap({ ambientLight: 'dim', lights: [lamp('near', 2, 1), lamp('far', 4, 5)] });
    const scene = buildScene(view([party()], map), 'Cripta', ME);
    expect(scene.map.lights.map((light) => light.id)).toStrictEqual(['near']);
  });

  test('all of them show on a map without fog', () => {
    const map = cutMap({ fog: false, lights: [lamp('near', 2, 1), lamp('far', 4, 5)] });
    expect(buildScene(view([party()], map), 'Cripta', ME).map.lights).toHaveLength(2);
  });
});

describe('the token of the person', () => {
  test('is the party token they own', () => {
    expect(buildScene(view([party()]), 'Cripta', ME).mine?.id).toBe('p1');
  });

  test('is the first of several', () => {
    const tokens = [party({ id: 'p2', x: 2, y: 2 }), party({ id: 'p3', x: 3, y: 3 })];
    expect(buildScene(view(tokens), 'Cripta', ME).mine?.id).toBe('p2');
  });

  test('is none for someone who owns no token', () => {
    expect(buildScene(view([party()]), 'Cripta', 'someone-else').mine).toBeNull();
  });

  test('is none when what they own is not of the party', () => {
    const owned = boardToken({
      id: 'pet',
      side: 'neutral',
      ownerId: ME,
      x: 1,
      y: 2,
      visibleToParty: true,
    });
    expect(buildScene(view([party({ ownerId: 'u2' }), owned]), 'Cripta', ME).mine).toBeNull();
  });
});

describe('the summary', () => {
  test('names the board, describes the map and lists who is in sight with their side', () => {
    const scene = buildScene(view([party(), foe('Orco', 3, 2)]), 'La cripta', ME);
    expect(scene.summary).toBe(
      'Tablero «La cripta». Mapa de 8 por 8 casillas: 8 muros, 1 luz, 2 fichas. Niebla activada. A la vista: Aldara (Del grupo), Orco (Hostil).',
    );
  });

  test('says when nobody is in sight', () => {
    const scene = buildScene(view([]), 'La cripta', ME);
    expect(scene.summary.endsWith(' Ninguna ficha a la vista.')).toBe(true);
  });
});

const carried = (id: string, tokenId: string, x: number, y: number): Light => ({
  ...lamp(id, x, y),
  tokenId,
});

const asViewer = (viewer: string, answer: ViewAnswer): ViewAnswer => ({ ...answer, viewer });

describe('the board as the game master sees it', () => {
  const lit = () => cutMap({ lights: [lamp('near', 2, 1), lamp('far', 4, 5)] });
  const gmScene = (tokens: BoardToken[], explored: number[] = []) =>
    buildScene(asViewer('gm', view(tokens, lit(), explored)), 'Cripta', ME);

  test('shows every token, the foes and the scenery out of sight too', () => {
    const scene = gmScene([party(), foe('far-orc', 4, 5), scenery('chest', 7, 7)]);
    expect(scene.map.tokens.map((token) => token.id)).toStrictEqual(['p1', 'far-orc', 'chest']);
  });

  test('keeps the hidden ones, as hidden', () => {
    const scene = gmScene([
      party(),
      boardToken({ id: 'h', side: 'foe', hidden: true, x: 5, y: 5 }),
    ]);
    expect(scene.map.tokens.find((token) => token.id === 'h')?.hidden).toBe(true);
  });

  test('shows every light, in sight or not', () => {
    expect(gmScene([party()]).map.lights.map((light) => light.id)).toStrictEqual(['near', 'far']);
  });

  test('shades the fog faintly: what the party sees, remembers and has not seen', () => {
    const scene = gmScene([party()], [at(6, 6)]);
    expect(scene.fog?.alpha[at(1, 1)]).toBe(0);
    expect(scene.fog?.alpha[at(6, 6)]).toBe(60);
    expect(scene.fog?.alpha[at(7, 7)]).toBe(110);
  });

  test('has no shade on a map without fog', () => {
    const scene = buildScene(asViewer('gm', view([party()], cutMap({ fog: false }))), 'Cripta', ME);
    expect(scene.fog).toBeNull();
    expect(scene.map.tokens).toHaveLength(1);
  });

  test('puts the tokens in the map before the lights that they carry, so that the map holds together', () => {
    const map = cutMap({ lights: [carried('torch', 'p1', 1, 1)] });
    const scene = buildScene(asViewer('gm', view([party()], map)), 'Cripta', ME);
    expect(() => assertGridMap(scene.map)).not.toThrow();
    expect(scene.map.lights.map((light) => light.tokenId)).toStrictEqual(['p1']);
  });

  test('marks the copies apart, for the game master alone, and names them in the summary', () => {
    const copy = foe('twin', 5, 5);
    const tokens = [party(), { ...copy, copyOf: 'far-orc' }, foe('far-orc', 4, 5)];
    const scene = gmScene(tokens);
    expect(scene.secrets).toStrictEqual([{ id: 'twin', kind: 'copy', x: 5, y: 5, size: 1 }]);
    expect(scene.summary).toContain('twin (Hostil, copia)');
    expect(scene.summary).not.toContain('far-orc (Hostil, copia)');
    expect(buildScene(asViewer('party', view(tokens, lit())), 'Cripta', ME).secrets).toStrictEqual(
      [],
    );
  });

  test('the fog is cleared by the viewers the server names, and by no other token', () => {
    const dark = { ...lit(), ambientLight: 'dark' as const, lights: [] };
    const tokens = [party(), party({ id: 'twin', x: 6, y: 6, darkvisionFeet: 60 })];
    const fogOf = (viewers: string[]) =>
      buildScene({ ...asViewer('party', view(tokens, dark)), viewers }, 'Cripta', ME).fog?.alpha;
    expect(fogOf(['p1', 'twin'])?.[at(6, 6)]).toBe(0);
    expect(fogOf(['p1'])?.[at(6, 6)]).toBe(255);
  });

  test('marks the disguised ones apart, for the game master, with the truth as their name', () => {
    const covered = {
      ...foe('doppel', 5, 5),
      cover: { label: 'La posadera', side: 'neutral' as const, portrait: null },
    };
    const scene = gmScene([party(), covered]);
    expect(scene.secrets).toStrictEqual([{ id: 'doppel', kind: 'disguise', x: 5, y: 5, size: 1 }]);
    expect(scene.summary).toContain('doppel (Hostil, disfrazada)');
  });

  test('the copies of a token of the party light nothing and clear no fog', () => {
    const dark = { ...lit(), ambientLight: 'dark' as const, lights: [] };
    const alone = gmScene([party()]);
    const withCopy = buildScene(
      asViewer(
        'gm',
        view([party(), party({ id: 'twin', x: 6, y: 6, copyOf: 'p1', darkvisionFeet: 60 })], dark),
      ),
      'Cripta',
      ME,
    );
    const without = buildScene(asViewer('gm', view([party()], dark)), 'Cripta', ME);
    expect(withCopy.fog?.alpha).toStrictEqual(without.fog?.alpha);
    expect(alone.secrets).toStrictEqual([]);
  });

  test('names the hidden ones in the summary', () => {
    const scene = gmScene([
      party(),
      boardToken({ id: 'h', side: 'foe', label: 'Sombra', hidden: true, x: 5, y: 5 }),
    ]);
    expect(scene.summary).toContain('A la vista: Aldara (Del grupo), Sombra (Hostil, oculta).');
  });
});

describe('the board as one player sees it', () => {
  const lit = () => cutMap({ lights: [lamp('near', 2, 1), lamp('far', 6, 6)] });
  const second = () => party({ id: 'p2', ownerId: 'u2', x: 6, y: 6, label: 'Bran' });
  const asBran = (tokens: BoardToken[]) =>
    buildScene(asViewer('u2', view(tokens, lit())), 'Cripta', ME);

  test('is what the party sees, from every token of it', () => {
    const scene = asBran([party(), second()]);
    expect(scene.fog?.alpha[at(1, 1)]).toBe(0);
    expect(scene.fog?.alpha[at(6, 6)]).toBe(0);
  });

  test('shows what a player is shown, as the foe in sight of another token', () => {
    const scene = asBran([party(), second(), foe('near-orc', 3, 2)]);
    expect(scene.map.tokens.map((token) => token.id)).toStrictEqual(['p1', 'p2', 'near-orc']);
  });

  test('has the token of that player as their own, and not that of the one asking', () => {
    expect(asBran([party(), second()]).mine?.id).toBe('p2');
  });

  test('has no token of their own when that player owns none', () => {
    const scene = buildScene(asViewer('u3', view([party(), second()], lit())), 'Cripta', ME);
    expect(scene.mine).toBeNull();
  });

  test('as the party or the master, has the token of the one asking', () => {
    expect(buildScene(view([party(), second()], lit()), 'Cripta', ME).mine?.id).toBe('p1');
    expect(
      buildScene(asViewer('gm', view([party(), second()], lit())), 'Cripta', 'u2').mine?.id,
    ).toBe('p2');
  });
});

describe('the props of the board', () => {
  const props = [
    placed('chair', 2, 2, 0, 'near'),
    placed('bench', 5, 6, 0, 'half-remembered'),
    placed('sarcophagus', 0, 6, 0, 'unseen'),
  ];
  const furnished = () => cutMap({ lights: [lamp('near', 2, 1)], props });
  const idsOf = (scene: ReturnType<typeof buildScene>) => scene.map.props?.map(({ id }) => id);

  test('a player is shown those on a cell the party sees or remembers, even one of their cells', () => {
    const scene = buildScene(view([party()], furnished(), [at(6, 6)]), 'Cripta', ME);
    expect(idsOf(scene)).toStrictEqual(['near', 'half-remembered']);
  });

  test('and none of those in a room the party has not been to', () => {
    expect(idsOf(buildScene(view([party()], furnished()), 'Cripta', ME))).toStrictEqual(['near']);
  });

  test('a prop lies in the cells it covers once turned: remembering its far cell is enough', () => {
    const turned = cutMap({
      lights: [lamp('near', 2, 1)],
      props: [placed('sarcophagus', 5, 5, 90, 'turned')],
    });
    expect(idsOf(buildScene(view([party()], turned, [at(6, 5)]), 'Cripta', ME))).toStrictEqual([
      'turned',
    ]);
    expect(idsOf(buildScene(view([party()], turned, [at(5, 6)]), 'Cripta', ME))).toStrictEqual([]);
  });

  test('the game master has them all, in sight or not', () => {
    const scene = buildScene(asViewer('gm', view([party()], furnished())), 'Cripta', ME);
    expect(idsOf(scene)).toStrictEqual(['near', 'half-remembered', 'unseen']);
  });

  test('a map without fog shows them all to everyone', () => {
    const open = cutMap({ fog: false, props });
    expect(idsOf(buildScene(view([party()], open), 'Cripta', ME))).toStrictEqual([
      'near',
      'half-remembered',
      'unseen',
    ]);
  });

  test('a map without props has none in the scene either, and the summary counts what is shown', () => {
    expect(buildScene(view([party()]), 'Cripta', ME).map).not.toHaveProperty('props');
    const scene = buildScene(view([party()], furnished(), [at(6, 6)]), 'Cripta', ME);
    expect(scene.summary).toContain('2 objetos');
  });
});
