import { describe, expect, test } from 'vitest';
import type { Sleeper } from '../../../src/domain/mechanics/RestPolicy';
import { srdRest } from '../../../src/domain/mechanics/srd/srdRest';
import type { Settled } from '../../../src/server/rest/needsPlan';
import type { RestSheet } from '../../../src/server/rest/ports';
import {
  blockers,
  charactersOn,
  diceOf,
  dieToSpend,
  membersOf,
  namedLines,
  playedBy,
  type Readable,
  restedLines,
  restersOf,
  spentCount,
  spentLine,
  startsShort,
  takesPart,
  writesOf,
} from '../../../src/server/rest/restPlan';
import {
  ALDARA,
  BOARD_A,
  BOARD_B,
  BRUNO,
  board,
  CLARA,
  characterToken,
  sheet,
} from './restFixtures';

const sheets = (entries: [string, RestSheet][]) => new Map(entries);

const writes = (
  boards: Parameters<typeof writesOf>[0],
  rested: Parameters<typeof writesOf>[1],
  takes: Parameters<typeof writesOf>[2] = new Map(),
) => writesOf(boards, rested, takes);

describe('who is at the table', () => {
  const boards = [
    board(BOARD_A, [
      characterToken(1, ALDARA, { label: 'Aldara' }),
      characterToken(2, BRUNO, { label: 'Bruno', exhaustion: 2 }),
      characterToken(3, ALDARA, { copyOf: 'a0000000-0000-4000-8000-000000000001', label: 'Eco' }),
      characterToken(4, ALDARA, { characterId: null, label: 'Orco', side: 'foe' }),
    ]),
    board(BOARD_B, [characterToken(5, ALDARA, { label: 'Aldara del bosque', exhaustion: 1 })]),
  ];

  test('is one for each character with a token that is not a copy, however many boards it is on', () => {
    expect(charactersOn(boards)).toStrictEqual([ALDARA, BRUNO]);
    const members = membersOf(
      srdRest,
      boards,
      sheets([
        [ALDARA, sheet()],
        [BRUNO, sheet()],
      ]),
      new Map(),
    );
    expect(members.map(({ characterId, name }) => [characterId, name])).toStrictEqual([
      [ALDARA, 'Aldara'],
      [BRUNO, 'Bruno'],
    ]);
    expect(members[0]?.placed.map(({ boardId, token }) => [boardId, token.id])).toStrictEqual([
      [BOARD_A, 'a0000000-0000-4000-8000-000000000001'],
      [BOARD_B, 'a0000000-0000-4000-8000-000000000005'],
    ]);
  });

  test('is as tired as its most tired token and carries what the sheet says and what it has spent', () => {
    const [aldara, bruno] = membersOf(
      srdRest,
      boards,
      sheets([
        [ALDARA, sheet()],
        [BRUNO, sheet({ hitPoints: 20 })],
      ]),
      new Map([[ALDARA, { '8': 2 }]]),
    ) as Readable[];
    expect(aldara?.sleeper).toStrictEqual({
      status: 'up',
      hitPoints: 5,
      maxHitPoints: 20,
      temporaryHitPoints: 3,
      exhaustion: 1,
      hitDice: { '10': 3 },
      spentHitDice: { '8': 2 },
      constitutionModifier: 2,
    });
    expect(aldara?.sheet).toStrictEqual(sheet());
    expect(aldara?.kind).toBe('rests');
    expect(bruno?.sleeper.exhaustion).toBe(2);
    expect(bruno?.sleeper.spentHitDice).toStrictEqual({});
  });

  test('has the dice its classes give, as the policy pools them', () => {
    const [aldara] = membersOf(
      srdRest,
      boards,
      sheets([
        [
          ALDARA,
          sheet({
            classDice: [
              { level: 2, die: 8 },
              { level: 3, die: 10 },
              { level: 1, die: 8 },
            ],
            constitutionModifier: -1,
          }),
        ],
      ]),
      new Map(),
    ) as Readable[];
    expect(aldara?.sleeper.hitDice).toStrictEqual({ '8': 3, '10': 3 });
    expect(aldara?.sleeper.constitutionModifier).toBe(-1);
  });

  test('cannot be read when its sheet cannot', () => {
    const [aldara, bruno] = membersOf(srdRest, boards, sheets([[BRUNO, sheet()]]), new Map());
    expect(aldara).toMatchObject({
      characterId: ALDARA,
      sheet: null,
      sleeper: null,
      kind: 'unreadable',
    });
    expect(bruno?.kind).toBe('rests');
  });
});

describe('how a character stands', () => {
  const standing = (tokens: Parameters<typeof characterToken>[2][], hitPoints: number) =>
    membersOf(
      srdRest,
      [
        board(
          BOARD_A,
          tokens.map((overrides, n) => characterToken(n + 1, ALDARA, overrides)),
        ),
      ],
      sheets([[ALDARA, sheet({ hitPoints })]]),
      new Map(),
    )[0]?.kind;
  const saves = (successes: number, failures: number, stable = false) => ({
    deathSaves: { successes, failures, stable },
  });

  test.each([
    ['up with any hit points', [{}], 1, 'rests'],
    ['dying at 0 with no saves', [{}], 0, 'refused'],
    ['stable at 0 once stabilised', [saves(0, 0, true)], 0, 'wakes'],
    ['dead after three failures', [saves(0, 3)], 0, 'out'],
  ])('is %s', (_, tokens, hitPoints, kind) => {
    expect(standing(tokens, hitPoints)).toBe(kind);
  });

  test('is the worst of its tokens when they disagree', () => {
    const stable = saves(0, 0, true);
    const dying = saves(0, 1);
    const dead = saves(0, 3);
    expect(standing([stable, stable], 0)).toBe('wakes');
    expect(standing([stable, {}], 0)).toBe('refused');
    expect(standing([stable, dying], 0)).toBe('refused');
    expect(standing([dying, stable], 0)).toBe('refused');
    expect(standing([dying, dead, stable], 0)).toBe('out');
    expect(standing([dead, dying], 0)).toBe('out');
    expect(standing([{}, {}], 4)).toBe('rests');
  });
});

describe('who rests', () => {
  const members = membersOf(
    srdRest,
    [
      board(BOARD_A, [
        characterToken(1, ALDARA),
        characterToken(2, BRUNO, { deathSaves: { successes: 0, failures: 3, stable: false } }),
        characterToken(3, CLARA),
      ]),
    ],
    sheets([
      [ALDARA, sheet({ hitPoints: 0 })],
      [BRUNO, sheet({ hitPoints: 0 })],
    ]),
    new Map(),
  );

  test('takes part unless it is dead or cannot be read', () => {
    expect(members.map((member) => [member.kind, takesPart(member)])).toStrictEqual([
      ['refused', true],
      ['out', false],
      ['unreadable', false],
    ]);
  });

  test('is all of those that take part when nobody is named', () => {
    expect(
      restersOf(members, null, takesPart)?.map(({ characterId }) => characterId),
    ).toStrictEqual([ALDARA]);
  });

  test('is those that are named, in that order', () => {
    const table = membersOf(
      srdRest,
      [board(BOARD_A, [characterToken(1, ALDARA), characterToken(2, BRUNO)])],
      sheets([
        [ALDARA, sheet()],
        [BRUNO, sheet()],
      ]),
      new Map(),
    );
    expect(
      restersOf(table, [BRUNO, ALDARA], takesPart)?.map(({ characterId }) => characterId),
    ).toStrictEqual([BRUNO, ALDARA]);
  });

  test.each([
    ['somebody who is not at the table', ['ca000000-0000-4000-8000-0000000000ff']],
    ['the dead', [BRUNO]],
    ['a sheet that cannot be read', [CLARA]],
    ['one of them among others that are fine', [ALDARA, CLARA]],
  ])('is nobody when %s is named', (_, ids) => {
    expect(restersOf(members, ids, takesPart)).toBeNull();
  });

  test('starts a short rest only when it is up', () => {
    const all = membersOf(
      srdRest,
      [
        board(BOARD_A, [
          characterToken(1, ALDARA),
          characterToken(2, BRUNO),
          characterToken(3, CLARA),
        ]),
      ],
      sheets([
        [ALDARA, sheet({ hitPoints: 0 })],
        [BRUNO, sheet({ hitPoints: 4 })],
      ]),
      new Map(),
    );
    expect(all.map(startsShort(srdRest))).toStrictEqual([false, true, false]);
    expect(
      restersOf(all, null, startsShort(srdRest))?.map(({ characterId }) => characterId),
    ).toStrictEqual([BRUNO]);
    expect(restersOf(all, [ALDARA], startsShort(srdRest))).toBeNull();
  });

  test('stands in the way for those that are dying and nobody else', () => {
    expect(blockers(members).map(({ characterId }) => characterId)).toStrictEqual([ALDARA]);
    expect(blockers([])).toStrictEqual([]);
  });
});

describe('what a rest writes', () => {
  const table = [
    board(
      BOARD_A,
      [
        characterToken(1, ALDARA, { label: 'Aldara', exhaustion: 2 }),
        characterToken(2, BRUNO, { label: 'Bruno' }),
        characterToken(3, CLARA, {
          label: 'Clara',
          conditions: ['prone', 'unconscious'],
          deathSaves: { successes: 1, failures: 2, stable: true },
        }),
      ],
      9,
    ),
    board(BOARD_B, [characterToken(4, ALDARA, { label: 'Aldara' })], 3),
  ];
  const members = membersOf(
    srdRest,
    table,
    sheets([
      [ALDARA, sheet({ updatedAt: 'a' })],
      [BRUNO, sheet({ updatedAt: 'b', hitPoints: 20, temporaryHitPoints: 0 })],
      [CLARA, sheet({ updatedAt: 'c', hitPoints: 0, temporaryHitPoints: 0 })],
    ]),
    new Map([[ALDARA, { '10': 1 }]]),
  ) as Readable[];
  const rested = members.map((member) => ({
    member,
    after: srdRest.afterLongRest(member.sleeper, null),
  }));

  test('puts the exhaustion of every token of the character and nothing on those that change nothing', () => {
    const { boards } = writes(table, rested);
    expect(boards).toStrictEqual([
      {
        id: BOARD_A,
        version: 9,
        tokens: [
          { id: 'a0000000-0000-4000-8000-000000000001', exhaustion: 1 },
          {
            id: 'a0000000-0000-4000-8000-000000000003',
            deathSuccesses: 0,
            deathFailures: 0,
            stable: false,
            conditions: ['prone'],
          },
        ],
      },
      {
        id: BOARD_B,
        version: 3,
        tokens: [{ id: 'a0000000-0000-4000-8000-000000000004', exhaustion: 1 }],
      },
    ]);
  });

  test('says every board it was made from, even one where nothing changes', () => {
    expect(writes(table, []).boards).toStrictEqual([
      { id: BOARD_A, version: 9, tokens: [] },
      { id: BOARD_B, version: 3, tokens: [] },
    ]);
  });

  test('gives the numbers of a sheet only when they change, with the stamp it was read at', () => {
    expect(writes(table, rested).sheets).toStrictEqual([
      { characterId: ALDARA, updatedAt: 'a', current: 20, temporary: 0 },
      { characterId: BRUNO, updatedAt: 'b' },
      { characterId: CLARA, updatedAt: 'c', current: 1 },
    ]);
    const onlyTemporary = members[0] as Readable;
    const full = { ...onlyTemporary, sleeper: { ...onlyTemporary.sleeper, hitPoints: 20 } };
    expect(
      writes(table, [{ member: full, after: srdRest.afterLongRest(full.sleeper, null) }]).sheets,
    ).toStrictEqual([{ characterId: ALDARA, updatedAt: 'a', temporary: 0 }]);
  });

  test('says what is spent only for who had spent something', () => {
    expect(writes(table, rested).wear).toStrictEqual([{ characterId: ALDARA, spentHitDice: {} }]);
  });

  test('does not touch what has the same dice spent', () => {
    const [aldara] = members as [Readable];
    expect(
      writes(table, [{ member: aldara, after: { ...aldara.sleeper, spentHitDice: { '10': 1 } } }])
        .wear,
    ).toStrictEqual([]);
    expect(
      writes(table, [{ member: aldara, after: { ...aldara.sleeper, spentHitDice: { '10': 0 } } }])
        .wear,
    ).toHaveLength(1);
    expect(
      writes(table, [{ member: aldara, after: { ...aldara.sleeper, spentHitDice: { '8': 1 } } }])
        .wear,
    ).toHaveLength(1);
    expect(
      writes(table, [
        { member: aldara, after: { ...aldara.sleeper, spentHitDice: { '10': 1, '8': 0 } } },
      ]).wear,
    ).toHaveLength(1);
  });
});

describe('what a day of food and water writes', () => {
  const table = [
    board(
      BOARD_A,
      [
        characterToken(1, ALDARA, { label: 'Aldara', exhaustion: 2 }),
        characterToken(2, BRUNO, { label: 'Bruno' }),
      ],
      9,
    ),
  ];
  const [aldara, bruno] = membersOf(
    srdRest,
    table,
    sheets([
      [ALDARA, sheet({ updatedAt: 'a' })],
      [BRUNO, sheet({ updatedAt: 'b', hitPoints: 20, temporaryHitPoints: 0 })],
    ]),
    new Map(),
  ) as [Readable, Readable];
  const day = (overrides: Partial<Settled> = {}): Settled => ({
    cost: {
      id: ALDARA,
      intake: { food: 'all', water: 'half' },
      taken: [],
      waterskins: 1,
      save: null,
      ifPassed: { exhaustion: 2, daysWithoutFood: 0, hungerLevels: 0, thirstLevels: 1 },
      ifFailed: { exhaustion: 2, daysWithoutFood: 0, hungerLevels: 0, thirstLevels: 1 },
      fate: 'survives',
    },
    save: null,
    state: { exhaustion: 2, daysWithoutFood: 0, hungerLevels: 0, thirstLevels: 1 },
    wear: { daysWithoutFood: 0, hungerLevels: 0, thirstLevels: 1, emptyWaterskins: 1 },
    dies: false,
    ...overrides,
  });

  test('takes from the equipment of the sheet what the day took and says it with the stamp', () => {
    const takes = new Map([[ALDARA, { rations: 2 }]]);
    expect(
      writes(
        table,
        [
          { member: aldara, after: aldara.sleeper },
          { member: bruno, after: bruno.sleeper },
        ],
        takes,
      ).sheets,
    ).toStrictEqual([
      { characterId: ALDARA, updatedAt: 'a', take: { rations: 2 } },
      { characterId: BRUNO, updatedAt: 'b' },
    ]);
  });

  test('writes what a character counts of hunger and thirst once the day is over, with the dice if they changed', () => {
    const rested = [
      { member: aldara, after: aldara.sleeper, day: day() },
      { member: bruno, after: { ...bruno.sleeper, spentHitDice: { '8': 1 } }, day: day() },
    ];
    expect(writes(table, rested).wear).toStrictEqual([
      {
        characterId: ALDARA,
        needs: { daysWithoutFood: 0, hungerLevels: 0, thirstLevels: 1, emptyWaterskins: 1 },
      },
      {
        characterId: BRUNO,
        spentHitDice: { '8': 1 },
        needs: { daysWithoutFood: 0, hungerLevels: 0, thirstLevels: 1, emptyWaterskins: 1 },
      },
    ]);
  });

  test('leaves the token of whoever died on the ground, without the death saves it might have had', () => {
    const dead = {
      member: aldara,
      after: { ...aldara.sleeper, exhaustion: 6 },
      day: day({ dies: true }),
    };
    expect(writes(table, [dead]).boards[0]?.tokens).toStrictEqual([
      {
        id: 'a0000000-0000-4000-8000-000000000001',
        exhaustion: 6,
        deathSuccesses: 0,
        deathFailures: 3,
        stable: false,
      },
    ]);
  });

  test('says in the line what each ate and drank, and the save and the death', () => {
    const lines = restedLines(
      [
        { member: aldara, after: aldara.sleeper, day: day() },
        {
          member: bruno,
          after: bruno.sleeper,
          day: day({ save: { total: 8, dc: 10 }, dies: true }),
        },
      ],
      false,
    );
    expect(lines).toStrictEqual([
      { name: 'Aldara', food: 'all', water: 'half' },
      { name: 'Bruno', food: 'all', water: 'half', save: { total: 8, dc: 10 }, dies: true },
    ]);
  });
});

describe('what the group is told of a rest', () => {
  const table = (extra: Parameters<typeof characterToken>[2] = {}) => [
    board(BOARD_A, [
      characterToken(1, ALDARA, { label: 'Aldara', exhaustion: 2 }),
      characterToken(2, BRUNO, { label: 'Bruno', ...extra }),
      characterToken(3, CLARA, {
        label: 'Clara',
        deathSaves: { successes: 0, failures: 0, stable: true },
      }),
    ]),
  ];
  const lines = (boards = table()) => {
    const members = membersOf(
      srdRest,
      boards,
      sheets([
        [ALDARA, sheet()],
        [BRUNO, sheet({ hitPoints: 20, temporaryHitPoints: 0 })],
        [CLARA, sheet({ hitPoints: 0 })],
      ]),
      new Map(),
    ) as Readable[];
    return restedLines(
      members.map((member) => ({ member, after: srdRest.afterLongRest(member.sleeper, null) })),
      false,
    );
  };

  test('is what each recovered: hit points gained, exhaustion lost, and who was got up', () => {
    expect(lines()).toStrictEqual([
      { name: 'Aldara', hp: 15, exhaustion: { from: 2, to: 1 } },
      { name: 'Bruno' },
      { name: 'Clara', hp: 1, wakes: true },
    ]);
  });

  test('says only the death of a journey, and not that somebody was got up, once they rest again', () => {
    const [aldara, , clara] = membersOf(
      srdRest,
      table(),
      sheets([
        [ALDARA, sheet()],
        [BRUNO, sheet({ hitPoints: 20, temporaryHitPoints: 0 })],
        [CLARA, sheet({ hitPoints: 0 })],
      ]),
      new Map(),
    ) as Readable[];
    const rested = [
      { member: aldara as Readable, after: { ...(aldara as Readable).sleeper, hitPoints: 20 } },
      { member: clara as Readable, after: { ...(clara as Readable).sleeper, hitPoints: 20 } },
    ];
    expect(restedLines(rested, true)).toStrictEqual([
      { name: 'Aldara', hp: 15 },
      { name: 'Clara', hp: 20 },
    ]);
    expect(restedLines(rested, false)[1]).toStrictEqual({ name: 'Clara', hp: 20, wakes: true });
  });

  test('says nobody was got up by a night without sleep', () => {
    const [clara] = membersOf(
      srdRest,
      table(),
      sheets([
        [ALDARA, sheet()],
        [BRUNO, sheet({ hitPoints: 20, temporaryHitPoints: 0 })],
        [CLARA, sheet({ hitPoints: 0 })],
      ]),
      new Map(),
    ).slice(2) as [Readable];
    expect(restedLines([{ member: clara, after: clara.sleeper }], false)).toStrictEqual([
      { name: 'Clara' },
    ]);
  });

  test('uses the name the group knows and never more than a line holds', () => {
    const long = 'ñ'.repeat(81);
    expect(
      lines(
        table({ label: long, cover: { label: 'Mercader', side: 'neutral', portrait: null } }),
      )[1]?.name,
    ).toBe('Mercader');
    expect(lines(table({ label: long }))[1]?.name).toBe('ñ'.repeat(80));
    expect(lines(table({ label: 'ñ'.repeat(80) }))[1]?.name).toBe('ñ'.repeat(80));
  });

  test('leaves out who the group does not see', () => {
    expect(lines(table({ side: 'foe', hidden: true })).map(({ name }) => name)).toStrictEqual([
      'Aldara',
      'Clara',
    ]);
  });

  test('says who is seen on any of their boards', () => {
    const boards = [
      board(BOARD_A, [characterToken(1, ALDARA, { label: 'Oculta', side: 'foe', hidden: true })]),
      board(BOARD_B, [characterToken(2, ALDARA, { label: 'Aldara' })]),
    ];
    const [member] = membersOf(srdRest, boards, sheets([[ALDARA, sheet()]]), new Map()) as [
      Readable,
    ];
    expect(
      restedLines([{ member, after: srdRest.afterLongRest(member.sleeper, null) }], false)[0]?.name,
    ).toBe('Aldara');
  });
});

describe('the hit dice of a character', () => {
  const sleeper = (overrides: Partial<Sleeper> = {}): Sleeper => ({
    status: 'up',
    hitPoints: 5,
    maxHitPoints: 20,
    temporaryHitPoints: 0,
    exhaustion: 0,
    hitDice: { '8': 3, '10': 5 },
    spentHitDice: { '10': 2 },
    constitutionModifier: 1,
    ...overrides,
  });

  test('are counted by size, with how many are left, from the smallest', () => {
    expect(diceOf(srdRest, sleeper())).toStrictEqual([
      { sides: 8, total: 3, left: 3 },
      { sides: 10, total: 5, left: 3 },
    ]);
    expect(diceOf(srdRest, sleeper({ hitDice: {} }))).toStrictEqual([]);
  });

  test('are left to the policy to count', () => {
    const odd = { ...srdRest, hitDiceLeft: () => ({ '10': 1 }) };
    expect(diceOf(odd, sleeper())).toStrictEqual([
      { sides: 8, total: 3, left: 0 },
      { sides: 10, total: 5, left: 1 },
    ]);
  });
});

describe('who is at a short rest, who spends and what the group is told', () => {
  const OWNER = 'person-1';
  const table = [
    board(BOARD_A, [
      characterToken(1, ALDARA, { label: 'Aldara', ownerId: OWNER }),
      characterToken(2, BRUNO, {
        label: 'Bruno',
        ownerId: OWNER,
        cover: { label: 'Mercader', side: 'neutral', portrait: null },
      }),
      characterToken(3, CLARA, { label: 'Clara', ownerId: OWNER, side: 'foe', hidden: true }),
    ]),
    board(BOARD_B, [characterToken(4, ALDARA, { label: 'Aldara del bosque', ownerId: null })]),
  ];
  const members = membersOf(
    srdRest,
    table,
    sheets([
      [ALDARA, sheet()],
      [BRUNO, sheet()],
      [CLARA, sheet()],
    ]),
    new Map(),
  );
  const [aldara, bruno, clara] = members as [Readable, Readable, Readable];

  test('lists the people that are shown, by the name the group knows them by', () => {
    expect(namedLines(members)).toStrictEqual([{ name: 'Aldara' }, { name: 'Mercader' }]);
    expect(namedLines([])).toStrictEqual([]);
  });

  test('is played by whoever owns a token of it that is shown', () => {
    expect(playedBy(aldara, OWNER)).toBe(true);
    expect(playedBy(aldara, 'someone-else')).toBe(false);
    expect(playedBy(clara, OWNER)).toBe(false);
    const other = membersOf(
      srdRest,
      [board(BOARD_B, [characterToken(4, ALDARA, { ownerId: null })])],
      sheets([[ALDARA, sheet()]]),
      new Map(),
    )[0] as Readable;
    expect(playedBy(other, OWNER)).toBe(false);
  });

  test('is played through the token that is theirs even when another is the first', () => {
    const both = membersOf(
      srdRest,
      [
        board(BOARD_A, [characterToken(1, ALDARA, { ownerId: null })]),
        board(BOARD_B, [characterToken(2, ALDARA, { ownerId: OWNER })]),
      ],
      sheets([[ALDARA, sheet()]]),
      new Map(),
    )[0] as Readable;
    expect(playedBy(both, OWNER)).toBe(true);
  });

  test('says a die spent to everyone when the group is shown the character', () => {
    expect(spentLine(aldara, 8)).toStrictEqual({
      visibility: 'all',
      who: [{ name: 'Aldara', die: 8 }],
    });
    expect(spentLine(bruno, 10).who[0]?.name).toBe('Mercader');
  });

  test('says it to the game master alone, by its name, when the group is not shown it', () => {
    expect(spentLine(clara, 6)).toStrictEqual({
      visibility: 'gm',
      who: [{ name: 'Clara', die: 6 }],
    });
    const long = membersOf(
      srdRest,
      [
        board(BOARD_A, [
          characterToken(1, ALDARA, { label: 'ñ'.repeat(81), side: 'foe', hidden: true }),
        ]),
      ],
      sheets([[ALDARA, sheet()]]),
      new Map(),
    )[0] as Readable;
    expect(spentLine(long, 6).who[0]?.name).toBe('ñ'.repeat(80));
  });
});

describe('the hit die a character that nobody plays spends', () => {
  const sleeper = (overrides: Partial<Sleeper> = {}): Sleeper => ({
    status: 'up',
    hitPoints: 10,
    maxHitPoints: 20,
    temporaryHitPoints: 0,
    exhaustion: 0,
    hitDice: { '8': 2 },
    spentHitDice: {},
    constitutionModifier: 1,
    ...overrides,
  });

  test('is one while it misses at least the average of the die, and not before', () => {
    expect(dieToSpend(srdRest, sleeper({ hitDice: { '7': 1 }, hitPoints: 16 }))).toBe(7);
    expect(dieToSpend(srdRest, sleeper({ hitDice: { '7': 1 }, hitPoints: 17 }))).toBeNull();
    expect(dieToSpend(srdRest, sleeper({ hitDice: { '8': 1 }, hitPoints: 15 }))).toBe(8);
    expect(dieToSpend(srdRest, sleeper({ hitDice: { '8': 1 }, hitPoints: 16 }))).toBeNull();
  });

  test('is the biggest that it misses enough for, of the sizes that it has', () => {
    const dice = { hitDice: { '6': 1, '12': 1, '8': 1 } };
    expect(dieToSpend(srdRest, sleeper({ ...dice, hitPoints: 13 }))).toBe(12);
    expect(dieToSpend(srdRest, sleeper({ ...dice, hitPoints: 14 }))).toBe(8);
    expect(dieToSpend(srdRest, sleeper({ ...dice, hitPoints: 16 }))).toBe(6);
    expect(dieToSpend(srdRest, sleeper({ ...dice, hitPoints: 17 }))).toBeNull();
  });

  test('is none of a size that is all spent, which the biggest may be', () => {
    const spent = sleeper({
      hitDice: { '6': 1, '12': 1 },
      spentHitDice: { '12': 1 },
      hitPoints: 1,
    });
    expect(dieToSpend(srdRest, spent)).toBe(6);
    expect(dieToSpend(srdRest, { ...spent, spentHitDice: { '12': 1, '6': 1 } })).toBeNull();
  });

  test('is none for a character that has no dice, or has them all but cannot spend them', () => {
    expect(dieToSpend(srdRest, sleeper({ hitDice: {}, hitPoints: 1 }))).toBeNull();
    expect(dieToSpend(srdRest, sleeper({ status: 'stable', hitPoints: 0 }))).toBeNull();
  });

  test('is left to the policy to say whether a die can be spent', () => {
    const never = { ...srdRest, hitDieRoll: () => null };
    expect(dieToSpend(never, sleeper({ hitPoints: 1 }))).toBeNull();
  });
});

describe('how many hit dice a character has spent', () => {
  test('is the sum of every size, and none when it has spent nothing', () => {
    const base = {
      status: 'up',
      hitPoints: 1,
      maxHitPoints: 2,
      temporaryHitPoints: 0,
      exhaustion: 0,
      hitDice: {},
      constitutionModifier: 0,
    } as const;
    expect(spentCount({ ...base, spentHitDice: { '6': 2, '8': 3 } })).toBe(5);
    expect(spentCount({ ...base, spentHitDice: {} })).toBe(0);
  });
});
