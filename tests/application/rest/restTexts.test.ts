import { describe, expect, test } from 'vitest';
import type { EventContent } from '../../../src/application/gamelog/GameEvent';
import type { HitDiceView, RestError, RestMember } from '../../../src/application/rest/RestGateway';
import {
  blockedText,
  dayLabel,
  diceText,
  endDayLabel,
  endsDay,
  finishLabel,
  hitDiceText,
  memberText,
  restErrorMessage,
  restedText,
  restIntro,
  restMemberText,
  restSeparator,
  restSummary,
  shortMemberText,
  spendErrorMessage,
  spendLabel,
  spentText,
  windowText,
} from '../../../src/application/rest/restTexts';

const member = (over: Partial<RestMember> = {}): RestMember => ({
  characterId: 'c1',
  name: 'Ana',
  kind: 'rests',
  chosen: true,
  hitPoints: { from: 3, to: 12, max: 12 },
  temporaryHitPoints: null,
  exhaustion: null,
  dice: null,
  short: null,
  ...over,
});

const started = (...dice: [number, number, number][]): RestMember['short'] => ({
  starts: true,
  dice: dice.map(([sides, total, left]) => ({ sides, total, left })),
});

test('the day and the button say the number', () => {
  expect(dayLabel(3)).toBe('Día 3');
  expect(endDayLabel(3)).toBe('Terminar el día 3');
  expect(restSeparator(3)).toBe('Día 4');
});

describe('what the rest does for a member', () => {
  test('says the points, the temporary points and the exhaustion', () => {
    expect(
      memberText(
        member({ temporaryHitPoints: { from: 5, to: 0 }, exhaustion: { from: 2, to: 1 } }),
      ),
    ).toBe('recupera 9 PG, pierde 5 PG temporales, cansancio 2 → 1');
  });

  test('says how many temporary points are lost, not their sum', () => {
    expect(memberText(member({ temporaryHitPoints: { from: 7, to: 3 } }))).toContain(
      'pierde 4 PG temporales',
    );
  });

  test('says the dice when the points are rolled', () => {
    expect(memberText(member({ dice: '1d8' }))).toBe('recupera PG según la tirada (1d8)');
  });

  test('says nothing is needed when nothing changes', () => {
    expect(
      memberText(
        member({
          hitPoints: { from: 12, to: 12, max: 12 },
          temporaryHitPoints: { from: 0, to: 0 },
          exhaustion: { from: 0, to: 0 },
        }),
      ),
    ).toBe('no necesita nada');
    expect(memberText(member({ hitPoints: null }))).toBe('no necesita nada');
  });

  test.each([
    ['wakes', 'se despierta con 1 PG, sin más beneficios'],
    ['out', 'ha muerto: no participa'],
    ['unreadable', 'no se puede leer su hoja: no participa'],
    ['refused', 'se está muriendo: hay que estabilizar antes, o dejar fuera del descanso'],
  ] as const)('for a member that %s', (kind, text) => {
    expect(memberText(member({ kind }))).toBe(text);
  });
});

describe('who stands in the way', () => {
  test('is nobody when nobody is dying', () => {
    expect(blockedText([member(), member({ kind: 'wakes' })])).toBeNull();
  });

  test('names the ones that are dying', () => {
    expect(
      blockedText([
        member({ kind: 'refused', name: 'Bruno' }),
        member(),
        member({ kind: 'refused', name: 'Cora' }),
      ]),
    ).toBe('Primero hay que estabilizar a Bruno y a Cora.');
  });
});

describe('what a short rest does for a member', () => {
  test('says the dice that may be spent, by size', () => {
    expect(diceText([{ sides: 8, total: 3, left: 2 }])).toBe('2 de 3 (d8)');
    expect(shortMemberText(member({ short: started([8, 3, 2], [10, 5, 5]) }), false)).toBe(
      'podrá gastar dados de golpe: 2 de 3 (d8), 5 de 5 (d10)',
    );
  });

  test('says there is none to spend when none is left', () => {
    expect(shortMemberText(member({ short: started([8, 3, 0]) }), false)).toBe(
      'no le quedan dados de golpe que gastar',
    );
    expect(shortMemberText(member({ short: started([8, 3, 0], [10, 1, 1]) }), false)).toBe(
      'podrá gastar dados de golpe: 0 de 3 (d8), 1 de 1 (d10)',
    );
  });

  test('says it gives nothing when it is interrupted', () => {
    expect(shortMemberText(member({ short: started([8, 3, 2]) }), true)).toBe('no recibe nada');
  });

  test.each([
    ['out', 'ha muerto: no participa'],
    ['unreadable', 'no se puede leer su hoja: no participa'],
  ] as const)('is the same for a member that is %s as for a long rest', (kind, text) => {
    expect(shortMemberText(member({ kind, short: started([8, 3, 2]) }), false)).toBe(text);
    expect(memberText(member({ kind }))).toBe(text);
  });

  test.each([
    ['cannot start one', { starts: false, dice: [] }],
    ['is not told of short rests', null],
  ])('says the one that %s is left out', (_, short) => {
    expect(shortMemberText(member({ kind: 'refused', short }), false)).toBe(
      'está a 0 PG: no puede empezar el descanso',
    );
  });

  test('is told for the rest the dialog is about to make', () => {
    const ana = member({ short: started([8, 3, 2]), exhaustion: { from: 2, to: 1 } });
    expect(restMemberText(ana, 'long', false)).toBe(memberText(ana));
    expect(restMemberText(ana, 'short', false)).toBe(shortMemberText(ana, false));
    expect(restMemberText(ana, 'long', true)).toBe(shortMemberText(ana, false));
    expect(restMemberText(ana, 'short', true)).toBe(shortMemberText(ana, true));
  });
});

describe('what the dialog says of the rest', () => {
  test('tells each one in its own words', () => {
    const words = [
      restIntro('long', false),
      restIntro('short', false),
      restIntro('long', true),
      restIntro('short', true),
    ];
    expect(new Set(words).size).toBe(4);
    expect(restIntro('long', false)).toContain('Se cierra el día con un descanso largo');
    expect(restIntro('short', true)).toBe('Un descanso corto interrumpido no da nada.');
  });

  test('labels the button by what it does', () => {
    expect(finishLabel('long', false, 3)).toBe('Terminar el día 3');
    expect(finishLabel('short', false, 3)).toBe('Terminar el descanso corto');
    expect(finishLabel('long', true, 3)).toBe('Terminar el descanso interrumpido');
    expect(finishLabel('short', true, 3)).toBe('Terminar el descanso interrumpido');
  });

  test('says that only a long rest that nothing interrupts ends the day', () => {
    expect(endsDay({ what: 'long', interrupted: false })).toBe(true);
    expect(endsDay({ what: 'long', interrupted: true })).toBe(false);
    expect(endsDay({ what: 'short', interrupted: false })).toBe(false);
    expect(endsDay({ what: 'spent', interrupted: false })).toBe(false);
  });
});

describe('what the block of the sheet says', () => {
  const view = (rolls: (string | null)[]): HitDiceView => ({
    characterId: 'c1',
    hitPoints: { current: 5, max: 12 },
    dice: rolls.map((roll, index) => ({ sides: 8 + index, total: 3, left: 2, roll })),
    open: true,
  });

  test('counts the hit dice left of each size', () => {
    expect(hitDiceText([{ sides: 8, total: 3, left: 2 }])).toBe('Dados de golpe: 2 de 3 (d8)');
    expect(
      hitDiceText([
        { sides: 8, total: 3, left: 2 },
        { sides: 10, total: 5, left: 0 },
      ]),
    ).toBe('Dados de golpe: 2 de 3 (d8), 0 de 5 (d10)');
  });

  test('says whether there is a die to spend while the short rest is open', () => {
    expect(windowText(view(['1d8+2']))).toMatch(/se gastan de uno en uno/);
    expect(windowText(view([null, '1d9+2']))).toMatch(/se gastan de uno en uno/);
    expect(windowText(view([null, null]))).toMatch(/no queda ningún dado/);
  });

  test('names the roll on the button and says what a die gave', () => {
    expect(spendLabel('1d8+2')).toBe('Tirar 1d8+2');
    expect(spentText({ healed: 6 })).toBe('Dado gastado: se recuperan 6 PG.');
    expect(spentText({ healed: 0 })).toBe('Dado gastado: los PG ya estaban al máximo.');
    expect(spentText({ healed: null })).toBe('Dado gastado.');
  });

  test('says why a die could not be spent', () => {
    expect(spendErrorMessage('forbidden')).toMatch(/quien juega a este personaje/);
    expect(spendErrorMessage('invalid_target')).toMatch(/no está en el descanso corto/);
    expect(spendErrorMessage('no_short_rest')).toBe('Ya no hay un descanso corto abierto.');
    expect(spendErrorMessage('cannot_spend')).toMatch(/0 PG/);
    expect(spendErrorMessage('network')).toBe(restErrorMessage('network'));
  });
});

describe('what the chat says', () => {
  const ana = { name: 'Ana', hp: 12, exhaustion: { from: 2, to: 1 }, wakes: false, die: null };
  const rest = (over: Partial<Extract<EventContent, { kind: 'rest' }>>) =>
    ({ kind: 'rest', what: 'long', day: 2, who: [], interrupted: false, ...over }) as Extract<
      EventContent,
      { kind: 'rest' }
    >;

  test('of one person', () => {
    expect(restedText(ana)).toBe('Ana recupera 12 PG, cansancio 2 → 1');
    expect(restedText({ ...ana, hp: null, exhaustion: null })).toBe('Ana descansa');
    expect(restedText({ name: 'Bruno', hp: 9, exhaustion: null, wakes: true, die: null })).toBe(
      'Bruno se despierta con 1 PG',
    );
  });

  test('of the day', () => {
    expect(restSummary(rest({ who: [ana, { ...ana, name: 'Bruno', exhaustion: null }] }))).toBe(
      'Descanso largo del día 2. Ana recupera 12 PG, cansancio 2 → 1. Bruno recupera 12 PG.',
    );
    expect(restSummary(rest({}))).toBe('Descanso largo del día 2.');
  });

  test('of a short rest, with who may spend hit dice', () => {
    const who = [ana, { ...ana, name: 'Bruno' }];
    expect(restSummary(rest({ what: 'short', who }))).toBe(
      'Descanso corto del día 2. Pueden gastar dados de golpe: Ana, Bruno.',
    );
    expect(restSummary(rest({ what: 'short' }))).toBe('Descanso corto del día 2.');
  });

  test('of a rest that was interrupted', () => {
    expect(restSummary(rest({ what: 'short', interrupted: true, who: [ana] }))).toBe(
      'Los interrumpen: el descanso corto del día 2 no da nada.',
    );
    expect(restSummary(rest({ interrupted: true, who: [ana] }))).toBe(
      'Los interrumpen: el descanso largo del día 2 cuenta como corto. Pueden gastar dados de golpe: Ana.',
    );
    expect(restSummary(rest({ interrupted: true }))).toBe(
      'Los interrumpen: el descanso largo del día 2 cuenta como corto.',
    );
  });

  test('of a die that was spent', () => {
    const spent = { ...ana, exhaustion: null, die: 8 };
    expect(restSummary(rest({ what: 'spent', who: [spent] }))).toBe(
      'Ana gasta un dado de golpe (d8) y recupera 12 PG.',
    );
    expect(restSummary(rest({ what: 'spent', who: [{ ...spent, hp: null }] }))).toBe(
      'Ana gasta un dado de golpe (d8): no recupera PG.',
    );
    expect(restSummary(rest({ what: 'spent', who: [{ ...spent, die: null }] }))).toBe(
      'Ana gasta un dado de golpe y recupera 12 PG.',
    );
  });

  test('of dice spent by several people, one sentence after another', () => {
    const spent = { ...ana, exhaustion: null, die: 8 };
    expect(
      restSummary(rest({ what: 'spent', who: [spent, { ...spent, name: 'Bruno', hp: 4 }] })),
    ).toBe(
      'Ana gasta un dado de golpe (d8) y recupera 12 PG. Bruno gasta un dado de golpe (d8) y recupera 4 PG.',
    );
  });
});

test('every error has its own words', () => {
  const errors: RestError[] = [
    'invalid_request',
    'campaign_not_found',
    'forbidden',
    'combat_running',
    'invalid_target',
    'nobody_to_rest',
    'someone_is_dying',
    'no_short_rest',
    'cannot_spend',
    'day_moved',
    'conflict',
    'rate_limited',
    'unavailable',
    'network',
    'unknown',
  ];
  const texts = errors.map(restErrorMessage);
  expect(new Set(texts).size).toBe(errors.length);
});
