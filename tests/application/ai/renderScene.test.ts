import { describe, expect, test } from 'vitest';
import { renderScene } from '../../../src/application/ai/renderScene';
import { baseInput, full, token } from './contextFixtures';

describe('the scene', () => {
  test('says who has fallen of those in sight', () => {
    const scene = renderScene(
      {
        ...baseInput().scene,
        tokens: [
          token({ id: 't-1', characterId: null, label: 'Huesos', side: 'foe', hpCurrent: 0 }),
          token({ id: 't-2', characterId: null, label: 'Goblin', side: 'foe', hpCurrent: 1 }),
        ],
      },
      full.monsters,
      'm',
    );
    expect(scene).toContain('- t-1 "Huesos" (foe) at 3,4, size 1, down, may speak\n');
    expect(scene).toContain('- t-2 "Goblin" (foe) at 3,4, size 1, may speak');
  });

  test('counts the death saves of whoever is dying, and only of them', () => {
    const fallen = (id: string, failures: number, stable = false) =>
      token({ id, label: 'Brisa', hpCurrent: 0, deathSaves: { successes: 1, failures, stable } });
    const scene = renderScene(
      {
        ...baseInput().scene,
        tokens: [fallen('p-1', 2), fallen('p-2', 2, true), fallen('p-3', 3)],
      },
      full.monsters,
      'm',
    );
    const at = '"Brisa" (party) at 3,4, size 1';
    expect(scene).toContain(
      `- p-1 ${at}, dying (death saves: 2 of 3 failed, 1 of 3 passed)\n- p-2 ${at}, stable\n- p-3 ${at}, dead`,
    );
  });

  test('says how far from the nearest of the party, and how hurt, each of the others is', () => {
    const foe = { characterId: null, side: 'foe', hpMax: 11, x: 19, y: 4 } as const;
    const scene = renderScene(
      {
        ...baseInput().scene,
        tokens: [
          token({ id: 'p-1', label: 'Aldara', side: 'party', x: 1, y: 4, hpCurrent: 1, hpMax: 9 }),
          token({ id: 'p-2', label: 'Bran "el Alto"', side: 'party', x: 3, y: 4 }),
          token({ ...foe, id: 't-1', label: 'Lobo', hpCurrent: 11 }),
          token({ ...foe, id: 't-2', label: 'Lobo', hpCurrent: 6 }),
          token({ ...foe, id: 't-3', label: 'Lobo', hpCurrent: 5 }),
          token({ ...foe, id: 't-4', label: 'Lobo', hpCurrent: 0 }),
          token({ ...foe, id: 't-5', label: 'Lobo', hpCurrent: null, hpMax: null }),
        ],
      },
      full.monsters,
      'm',
    );
    const wolf = (id: string) => scene.match(new RegExp(`- ${id} .*`))?.[0];
    const far = '"Lobo" (foe) at 19,4, size 1, 24 metres from "Bran \\"el Alto\\""';
    expect(wolf('p-1')).toBe('- p-1 "Aldara" (party) at 1,4, size 1');
    expect(wolf('t-1')).toBe(`- t-1 ${far}, may speak`);
    expect(wolf('t-2')).toBe(`- t-2 ${far}, hurt, may speak`);
    expect(wolf('t-3')).toBe(`- t-3 ${far}, badly hurt, may speak`);
    expect(wolf('t-4')).toBe(`- t-4 ${far}, down, may speak`);
    expect(wolf('t-5')).toBe(`- t-5 ${far}, may speak`);
  });

  test('says what ails those in sight, and nothing of what a disguise hides', () => {
    const ailing = { characterId: null, side: 'foe', conditions: ['poisoned', 'prone'] } as const;
    const scene = renderScene(
      {
        ...baseInput().scene,
        tokens: [
          token({ ...ailing, id: 't-1', label: 'Goblin', exhaustion: 2 }),
          token({
            ...ailing,
            id: 't-2',
            label: 'Goblin',
            cover: { label: 'Tendero', side: 'neutral', portrait: null },
          }),
        ],
      },
      full.monsters,
      'm',
    );
    expect(scene).toContain(
      '- t-1 "Goblin" (foe) at 3,4, size 1, conditions poisoned and prone and exhaustion 2, may speak\n',
    );
    expect(scene).toContain('- t-2 "Tendero" (neutral) at 3,4, size 1, may speak');
  });

  test('writes the scene as the party sees it, and apart the people out of sight and the hidden tokens', () => {
    const scene = renderScene(
      {
        location: 'Nave',
        mapWidth: 20,
        mapHeight: 15,
        cellFeet: 5,
        rollers: new Map(),
        tokens: [
          token({}),
          token({ id: 't-2', label: 'Goblin', side: 'foe', x: 5, y: 6, size: 2 }),
          token({ id: 't-3', label: 'Lurker', side: 'foe', visibleToParty: false }),
          token({ id: 't-4', label: 'Statue', side: 'ambient', hidden: true }),
        ],
        away: [token({ id: 't-5', label: 'Marga "la seca"', side: 'neutral', x: 7, y: 8 })],
        rolls: [],
      },
      full.monsters,
      'm',
    );
    expect(scene).toBe(
      [
        '# Current scene, as the party sees it',
        'Location: Nave',
        'Map: 20 by 15 cells, 1.5 metres each.',
        'Each token that is not of the party says how far it is from the nearest of them. Between any other two there are as many cells as the larger of the gaps between their columns and between their rows: count them before you say how far anyone is.',
        'Tokens in sight (id, label, side, column and row of the top left cell). One that is dying, down, stable or dead says so; any other is on its feet, even if it was told fallen. One hurt since it came to the board says so too, and one that the story tells wounded still is, even if its line says nothing:',
        '- t-1 "Aldara" (party) at 3,4, size 1',
        '- t-2 "Goblin" (foe) at 5,6, size 2, 3 metres from "Aldara", may speak',
        'People of the story on the map but out of the sight of the party now (tell nothing they do without being seen; one who travels with the party goes along if you name it):',
        '- t-5 "Marga \\"la seca\\"" at 7,8',
        'Secrets of the game master (the players do not know them: never reveal them in narration):',
        '- token t-4 "Statue" (ambient) at 3,4, size 1, is hidden from the players until you reveal it',
      ].join('\n'),
    );
  });

  test('tells the game master where a hidden foe stands and what creature it is, quoted', () => {
    const scene = renderScene(
      {
        ...baseInput().scene,
        tokens: [
          token({
            id: 't-7',
            label: 'Huesos "1"',
            side: 'foe',
            x: 8,
            y: 9,
            size: 2,
            hidden: true,
            monsterId: 'skeleton',
          }),
        ],
      },
      full.monsters,
      'm',
    );
    expect(scene).not.toContain(
      'Tokens in sight (id, label, side, column and row of the top left cell). One that is dying, down, stable or dead says so; any other is on its feet, even if it was told fallen. One hurt since it came to the board says so too, and one that the story tells wounded still is, even if its line says nothing:\n- t-7',
    );
    expect(scene.split('\n').at(-1)).toBe(
      '- token t-7 "Huesos \\"1\\"" (foe) at 8,9, size 2, is hidden from the players until you reveal it, Esqueleto, CR 1/4, languages: understands common, cannot speak',
    );
  });

  test('writes the size of a cell in the unit of the table', () => {
    const scene = { ...baseInput().scene, cellFeet: 10 };
    expect(renderScene(scene, full.monsters, 'm')).toContain('Map: 20 by 15 cells, 3 metres each.');
    expect(renderScene(scene, full.monsters, 'ft')).toContain('Map: 20 by 15 cells, 10 feet each.');
  });

  test('keeps for the game master, apart, which token is a copy of which', () => {
    const scene = renderScene(
      {
        location: 'Nave',
        mapWidth: 20,
        mapHeight: 15,
        cellFeet: 5,
        tokens: [token({}), token({ id: 't-2', copyOf: 't-1', x: 4 })],
        rolls: [],
        rollers: new Map(),
      },
      full.monsters,
      'm',
    );
    expect(scene.split('\n').slice(-2)).toStrictEqual([
      'Secrets of the game master (the players do not know them: never reveal them in narration):',
      '- token t-2 is an illusory copy of token t-1, which is the real one',
    ]);
    expect(scene).toContain('- t-2 "Aldara" (party) at 4,4, size 1');
  });

  describe('the creature of a token', () => {
    const sceneOf = (...tokens: Parameters<typeof token>[0][]) =>
      renderScene(
        { ...baseInput().scene, tokens: tokens.map((overrides) => token(overrides)) },
        full.monsters,
        'm',
      )
        .split('\n')
        .filter((line) => line.startsWith('- t-'));

    test('says what a token of the bestiary is, its challenge and its languages', () => {
      expect(
        sceneOf(
          { id: 't-2', label: 'Bicho', side: 'foe', monsterId: 'giant-spider' },
          { id: 't-3', label: 'Goblin', side: 'foe', monsterId: 'goblin-warrior' },
          { id: 't-4', label: 'Tendero', side: 'neutral', monsterId: 'commoner' },
          { id: 't-5', label: 'Huesos', side: 'foe', monsterId: 'skeleton' },
          { id: 't-6', label: 'Raro', side: 'foe', monsterId: 'no-such-creature' },
        ),
      ).toStrictEqual([
        '- t-2 "Bicho" (foe) at 3,4, size 1, Araña gigante, CR 1, languages: none',
        '- t-3 "Goblin" (foe) at 3,4, size 1, Guerrero goblin, CR 1/4, languages: common, goblin, may speak',
        '- t-4 "Tendero" (neutral) at 3,4, size 1, Plebeyo, CR 0, languages: common, may speak',
        '- t-5 "Huesos" (foe) at 3,4, size 1, Esqueleto, CR 1/4, languages: understands common, cannot speak',
        '- t-6 "Raro" (foe) at 3,4, size 1, may speak',
      ]);
    });

    test('keeps the creature of a disguised token among the secrets, not where the party reads it', () => {
      const lines = renderScene(
        {
          ...baseInput().scene,
          tokens: [
            token({
              id: 't-2',
              label: 'Doppelganger',
              side: 'foe',
              monsterId: 'giant-spider',
              cover: { label: 'Posadera', side: 'neutral', portrait: null },
            }),
          ],
        },
        full.monsters,
        'm',
      ).split('\n');
      expect(lines.find((line) => line.startsWith('- t-2'))).toBe(
        '- t-2 "Posadera" (neutral) at 3,4, size 1',
      );
      expect(lines.at(-1)).toBe(
        '- token t-2 is shown to the players as "Posadera" (neutral) but it really is "Doppelganger" (foe), Araña gigante, CR 1, languages: none',
      );
    });
  });
});

describe('the days and the rests of the scene', () => {
  const render = (extra: object = {}) =>
    renderScene({ ...baseInput().scene, ...extra }, full.monsters, 'm').split('\n');

  test('tells the day of the game, right after the location', () => {
    const lines = render({ day: 4 });
    expect(lines.slice(0, 3)).toStrictEqual([
      '# Current scene, as the party sees it',
      `Location: ${baseInput().scene.location}`,
      'Day of the game: 4',
    ]);
  });

  test('tells who may spend hit dice while a short rest is open, by their quoted names', () => {
    const lines = render({ day: 2, shortRest: ['Aldara', 'Bruno "el Rojo"'] });
    expect(lines[3]).toBe(
      'A short rest is open: "Aldara", "Bruno \\"el Rojo\\"" may spend hit dice, one at a time.',
    );
  });
});

describe('the ground of the scene', () => {
  const render = (ground?: string) =>
    renderScene(
      { ...baseInput().scene, ...(ground === undefined ? {} : { ground }) },
      full.monsters,
      'm',
    );

  test('comes right after the tokens and the objects, as it was given', () => {
    const text = render('Ground near\n0: 0-3');
    expect(text.split('\n').slice(-2)).toStrictEqual(['Ground near', '0: 0-3']);
  });
});
