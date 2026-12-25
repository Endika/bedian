import { describe, expect, test } from 'vitest';
import type { EventContent } from '../../../src/application/gamelog/GameEvent';
import type {
  HitDiceView,
  NeedsDiner,
  NeedsView,
  RestError,
  RestMember,
} from '../../../src/application/rest/RestGateway';
import {
  atRisk,
  blockedText,
  DEATH_CONFIRM,
  dayLabel,
  diceText,
  dinerText,
  eatenText,
  endDayLabel,
  endsDay,
  failNote,
  fateText,
  finishLabel,
  foodLabel,
  hitDiceText,
  journeyHeadline,
  journeyLines,
  journeyMissingText,
  journeyRationsText,
  journeyStopText,
  memberText,
  missingText,
  needsBlockLines,
  needsSummary,
  restErrorMessage,
  restedText,
  restIntro,
  restMemberText,
  restSeparator,
  restSummary,
  riskOf,
  SLEEP_OFF_TEXT,
  SLEEP_ON_NOTE,
  SLEEP_TITLE,
  SLEEP_TURN_OFF,
  SLEEP_TURN_ON,
  saveAskedText,
  shortMemberText,
  sleepDinerText,
  spendErrorMessage,
  spendLabel,
  spentText,
  tiredText,
  waterLabel,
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
  expect(restSeparator(3, 1)).toBe('Día 4');
  expect(restSeparator(3, 5)).toBe('Día 8');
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
    ).toBe('no ha perdido PG');
    expect(memberText(member({ hitPoints: null }))).toBe('no ha perdido PG');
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
    expect(
      blockedText([
        member({ kind: 'refused', name: 'Bruno' }),
        member({ kind: 'refused', name: 'Cora' }),
        member({ kind: 'refused', name: 'Dani' }),
      ]),
    ).toBe('Primero hay que estabilizar a Bruno, a Cora y a Dani.');
    expect(blockedText([member({ kind: 'refused', name: 'Bruno' })])).toBe(
      'Primero hay que estabilizar a Bruno.',
    );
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

  test('says a night without sleep gives nothing but what hunger and thirst do', () => {
    const ana = member({ exhaustion: { from: 2, to: 3 } });
    expect(restMemberText(ana, 'sleepless', false)).toBe('no recupera nada, cansancio 2 → 3');
    expect(restMemberText(member({ exhaustion: { from: 2, to: 2 } }), 'sleepless', false)).toBe(
      'no recupera nada',
    );
    expect(restMemberText(member({ exhaustion: null }), 'sleepless', false)).toBe(
      'no recupera nada',
    );
    expect(restMemberText(member({ kind: 'wakes' }), 'sleepless', false)).toBe('no recupera nada');
    expect(restMemberText(member({ kind: 'out' }), 'sleepless', false)).toBe(
      'ha muerto: no participa',
    );
    expect(restMemberText(member({ kind: 'refused' }), 'sleepless', false)).toBe(
      memberText(member({ kind: 'refused' })),
    );
  });
});

describe('what the dialog says of the rest', () => {
  test('tells each one in its own words', () => {
    const words = [
      restIntro('long', false, 1),
      restIntro('short', false, 1),
      restIntro('long', true, 1),
      restIntro('short', true, 1),
      restIntro('sleepless', false, 1),
      restIntro('long', false, 2),
      restIntro('sleepless', false, 2),
    ];
    expect(new Set(words).size).toBe(7);
    expect(restIntro('long', false, 1)).toContain('Se cierra el día con un descanso largo');
    expect(restIntro('short', true, 1)).toBe('Un descanso corto interrumpido no da nada.');
    expect(restIntro('long', false, 30)).toBe(restIntro('long', false, 2));
  });

  test('is told of a journey by its words, and a night without sleep by its own', () => {
    expect(restIntro('long', false, 2)).toContain('varios días');
    expect(restIntro('sleepless', false, 2)).toContain('sin dormir');
    expect(restIntro('sleepless', false, 1)).toContain('noche sin dormir');
  });

  test('labels the button by what it does', () => {
    expect(finishLabel('long', false, 3, 1)).toBe('Terminar el día 3');
    expect(finishLabel('short', false, 3, 1)).toBe('Terminar el descanso corto');
    expect(finishLabel('long', true, 3, 1)).toBe('Terminar el descanso interrumpido');
    expect(finishLabel('short', true, 3, 1)).toBe('Terminar el descanso interrumpido');
    expect(finishLabel('sleepless', false, 3, 1)).toBe('Pasar el día 3 sin dormir');
    expect(finishLabel('long', false, 3, 2)).toBe('Pasar 2 días');
    expect(finishLabel('long', false, 3, 2, true)).toBe('Pasar 2 días');
    expect(finishLabel('sleepless', false, 3, 1, true)).toBe('Pasar 1 día');
    expect(finishLabel('short', false, 3, 1, true)).toBe('Terminar el descanso corto');
    expect(finishLabel('long', true, 3, 1, true)).toBe('Terminar el descanso interrumpido');
    expect(finishLabel('sleepless', false, 3, 30)).toBe('Pasar 30 días');
  });

  test('says that only a long rest that nothing interrupts, or a night without sleep, ends the day', () => {
    expect(endsDay({ what: 'sleepless', interrupted: false })).toBe(true);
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
    needs: null,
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

  test('of one person that ate and drank, saved and died', () => {
    const fed = { ...ana, hp: null, exhaustion: null };
    expect(restedText({ ...fed, food: 'all', water: 'all' })).toBe(
      'Ana come y bebe lo que necesita',
    );
    expect(restedText({ ...fed, food: 'half', water: 'none' })).toBe(
      'Ana come la mitad o más, no bebe',
    );
    expect(restedText({ ...fed, food: 'little', water: 'little' })).toBe(
      'Ana come menos de la mitad, bebe menos de la mitad',
    );
    expect(restedText({ ...fed, food: 'none', water: 'half' })).toBe(
      'Ana no come, bebe la mitad o más',
    );
    expect(restedText({ ...fed, food: 'little', water: 'all', save: { total: 12, dc: 10 } })).toBe(
      'Ana come menos de la mitad, bebe lo que necesita, salvación de Constitución: 12 contra CD 10, la supera',
    );
    expect(restedText({ ...fed, save: { total: 10, dc: 10 } })).toContain('la supera');
    expect(restedText({ ...fed, save: { total: 9, dc: 10 }, dies: true })).toBe(
      'Ana salvación de Constitución: 9 contra CD 10, la falla, muere de agotamiento',
    );
    expect(restedText({ ...fed, sleepSave: { total: 15, dc: 15 } })).toBe(
      'Ana salvación de Constitución por no dormir: 15 contra CD 15, la supera',
    );
    expect(restedText({ ...fed, sleepSave: { total: 14, dc: 15 }, dies: true })).toBe(
      'Ana salvación de Constitución por no dormir: 14 contra CD 15, la falla, muere de agotamiento',
    );
    expect(restedText({ ...fed, food: 'all' })).toBe('Ana descansa');
    expect(restedText({ ...fed, water: 'all' })).toBe('Ana descansa');
  });

  test('of the food of the group', () => {
    expect(needsSummary({ rations: 1, foodHere: false, waterNear: true })).toBe(
      'Se gasta 1 ración. Hay agua cerca.',
    );
    expect(needsSummary({ rations: 4, foodHere: false, waterNear: false })).toBe(
      'Se gastan 4 raciones. No hay agua cerca: se vacían cantimploras.',
    );
    expect(needsSummary({ rations: 0, foodHere: true, waterNear: true })).toBe(
      'Hay comida en el lugar. Hay agua cerca.',
    );
    expect(
      restSummary(rest({ who: [ana], needs: { rations: 2, foodHere: false, waterNear: true } })),
    ).toBe(
      'Descanso largo del día 2. Ana recupera 12 PG, cansancio 2 → 1. Se gastan 2 raciones. Hay agua cerca.',
    );
  });

  test('of the day', () => {
    expect(restSummary(rest({ who: [ana, { ...ana, name: 'Bruno', exhaustion: null }] }))).toBe(
      'Descanso largo del día 2. Ana recupera 12 PG, cansancio 2 → 1. Bruno recupera 12 PG.',
    );
    expect(restSummary(rest({}))).toBe('Descanso largo del día 2.');
  });

  test('of a night without sleep', () => {
    expect(restSummary(rest({ what: 'sleepless', day: 4, who: [{ ...ana, hp: null }] }))).toBe(
      'Noche sin dormir del día 4. Ana cansancio 2 → 1.',
    );
  });

  test('of a journey, with what each got in all of it and the rations of all its days', () => {
    expect(
      restSummary(
        rest({
          day: 4,
          days: 3,
          who: [ana],
          needs: { rations: 5, foodHere: false, waterNear: true },
        }),
      ),
    ).toBe(
      'Viaje de 3 días con descanso cada noche, del día 4 al 6. Ana recupera 12 PG, cansancio 2 → 1. Se gastan 5 raciones. Hay agua cerca.',
    );
    expect(restSummary(rest({ what: 'sleepless', day: 4, days: 2 }))).toBe(
      'Viaje de 2 días sin dormir, del día 4 al 5.',
    );
    expect(restSummary(rest({ day: 4, days: 1 }))).toBe('Descanso largo del día 4.');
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

describe('what the dialog says of food and water', () => {
  const diner = (over: Partial<NeedsDiner> = {}): NeedsDiner => ({
    characterId: 'c1',
    food: 'all',
    water: 'all',
    rations: [],
    waterskins: 0,
    save: null,
    fate: 'survives',
    exhaustion: { passed: 1, failed: 1 },
    ...over,
  });
  const names = (id: string) => (id === 'c2' ? 'Bruno' : 'Ana');

  test('says what the group lacks, or nothing', () => {
    expect(missingText({ rations: 0, waterskins: 0 })).toBeNull();
    expect(missingText({ rations: 1, waterskins: 0 })).toBe('Al grupo le faltan 1 ración.');
    expect(missingText({ rations: 0, waterskins: 1 })).toBe(
      'Al grupo le faltan 1 cantimplora llena.',
    );
    expect(missingText({ rations: 2, waterskins: 3 })).toBe(
      'Al grupo le faltan 2 raciones y 3 cantimploras llenas.',
    );
  });

  test('says what one eats and drinks', () => {
    expect(eatenText('all', 'all')).toBe('come y bebe lo que necesita');
    expect(eatenText('all', 'half')).toBe('come lo que necesita, bebe la mitad o más');
    expect(dinerText(diner(), names)).toBe('come y bebe lo que necesita');
  });

  test('says whose rations it eats and what it drinks', () => {
    expect(
      dinerText(
        diner({
          rations: [
            { fromId: 'c1', count: 1 },
            { fromId: 'c2', count: 2 },
          ],
          waterskins: 1,
        }),
        names,
      ),
    ).toBe('come y bebe lo que necesita (1 ración propia, 2 raciones de Bruno, 1 cantimplora)');
    expect(dinerText(diner({ rations: [{ fromId: 'c1', count: 2 }], waterskins: 2 }), names)).toBe(
      'come y bebe lo que necesita (2 raciones propias, 2 cantimploras)',
    );
    expect(dinerText(diner({ rations: [{ fromId: 'c2', count: 1 }] }), names)).toBe(
      'come y bebe lo que necesita (1 ración de Bruno)',
    );
  });

  test('names whose food and water each control is', () => {
    expect(foodLabel('Ana')).toBe('Comida de Ana');
    expect(waterLabel('Ana')).toBe('Agua de Ana');
  });

  test('says the save it has to make', () => {
    expect(dinerText(diner({ food: 'little', save: { abilityId: 'con', dc: 10 } }), names)).toBe(
      'come menos de la mitad, bebe lo que necesita; tira la salvación de Constitución (CD 10)',
    );
    expect(saveAskedText({ abilityId: 'str', dc: 12 })).toBe('salvación de Fuerza (CD 12)');
    expect(saveAskedText({ abilityId: 'dex', dc: 1 })).toBe('salvación de Destreza (CD 1)');
    expect(saveAskedText({ abilityId: 'int', dc: 1 })).toBe('salvación de Inteligencia (CD 1)');
    expect(saveAskedText({ abilityId: 'wis', dc: 1 })).toBe('salvación de Sabiduría (CD 1)');
    expect(saveAskedText({ abilityId: 'cha', dc: 1 })).toBe('salvación de Carisma (CD 1)');
    expect(saveAskedText({ abilityId: 'luck', dc: 1 })).toBe('salvación de luck (CD 1)');
  });

  test('says who could die', () => {
    expect(fateText('survives')).toBeNull();
    expect(fateText('dies')).toBe('morirá');
    expect(fateText('diesIfSaveFails')).toBe('morirá si falla la salvación');
  });

  test('says what failing the save changes', () => {
    expect(failNote({ passed: 1, failed: 1 })).toBeNull();
    expect(failNote({ passed: 1, failed: 2 })).toBe('cansancio 2 si falla la salvación');
  });

  test('knows what a confirmation of a death is for: the people, and the day a journey stops on', () => {
    const counting = {
      mode: 'count' as const,
      foodHere: false,
      waterNear: true,
      missing: { rations: 0, waterskins: 0 },
      diners: [
        diner({ characterId: 'a', fate: 'dies' }),
        diner({ characterId: 'b', fate: 'dies' }),
      ],
    };
    const journey = (stop: { day: number; characterIds: string[] } | null) => ({
      asked: 3,
      days: 1,
      stop,
      rations: [],
      missing: { rations: 0, waterskins: 0, from: null },
      tired: [],
    });
    expect(riskOf(counting, null, null)).toBe('a,b');
    expect(riskOf(null, null, null)).toBe('');
    expect(riskOf(counting, null, journey(null))).toBe('');
    expect(riskOf(counting, null, journey({ day: 5, characterIds: ['b'] }))).toBe('5:b');
    expect(riskOf(counting, null, journey({ day: 6, characterIds: ['a', 'b'] }))).toBe('6:a,b');
  });

  test('counts the people the night asks a save of when the table asks it, and not what food says alone', () => {
    const sleep = (fates: NeedsDiner['fate'][]) => ({
      on: true as const,
      diners: fates.map((fate, at) => ({ characterId: `s${at}`, save: null, fate })),
    });
    expect(atRisk(null, sleep(['survives', 'diesIfSaveFails', 'dies']))).toStrictEqual([
      's1',
      's2',
    ]);
    expect(atRisk(null, sleep(['survives']))).toStrictEqual([]);
    expect(atRisk(null, { on: false })).toStrictEqual([]);
    const counting = {
      mode: 'count' as const,
      foodHere: false,
      waterNear: true,
      missing: { rations: 0, waterskins: 0 },
      diners: [diner({ characterId: 'a', fate: 'dies' })],
    };
    expect(atRisk(counting, { on: false })).toStrictEqual(['a']);
    expect(atRisk(counting, sleep(['survives']))).toStrictEqual([]);
    expect(riskOf(null, sleep(['dies']), null)).toBe('s0');
  });

  test('knows who the day could kill', () => {
    const counting = (fate: NeedsDiner['fate']) => ({
      mode: 'count' as const,
      foodHere: false,
      waterNear: true,
      missing: { rations: 0, waterskins: 0 },
      diners: [diner({ characterId: 'a' }), diner({ characterId: 'b', fate })],
    });
    expect(atRisk(null, null)).toStrictEqual([]);
    expect(atRisk({ mode: 'off' }, null)).toStrictEqual([]);
    expect(atRisk(counting('survives'), null)).toStrictEqual([]);
    expect(atRisk(counting('dies'), null)).toStrictEqual(['b']);
    expect(atRisk(counting('diesIfSaveFails'), null)).toStrictEqual(['b']);
  });
});

describe('what the dialog says of the nights without sleep', () => {
  test('says the save of one character and what failing it costs', () => {
    expect(sleepDinerText({ abilityId: 'con', dc: 15 })).toBe(
      'tira la salvación de Constitución (CD 15); si la falla, gana un nivel de cansancio',
    );
  });

  test('says the rule and the way to turn it on and off', () => {
    expect(SLEEP_TITLE).toBe('Noches sin dormir');
    expect(SLEEP_OFF_TEXT).toBe(
      'Noches sin dormir: sin salvación. Una noche sin descanso largo no cansa a nadie.',
    );
    expect(SLEEP_ON_NOTE).toBe(
      'Cada noche que se cierra sin descanso largo, quien participa tira una salvación de Constitución contra el cansancio: CD 10 la primera noche seguida y 5 más por cada noche que sigue. Quien la falla gana un nivel de cansancio. Un descanso largo empieza la cuenta de nuevo.',
    );
    expect(SLEEP_TURN_ON).toBe('Pedir salvación por no dormir');
    expect(SLEEP_TURN_OFF).toBe('Dejar de pedirla');
  });

  test('says that a death can be of exhaustion, whatever its cause', () => {
    expect(DEATH_CONFIRM).toBe('Entiendo que alguien puede morir de agotamiento, y quiero seguir.');
    expect(restErrorMessage('would_die')).toBe(
      'Con este día alguien podría morir de agotamiento. Confírmalo en el diálogo si quieres que ocurra.',
    );
  });
});

describe('what the dialog says of a journey', () => {
  const names = (id: string) => (id === 'a' ? 'Ana' : 'Bruno');

  test('says the days it closes and the one it arrives at', () => {
    expect(journeyHeadline(3, 4)).toBe('Se cierran 3 días: llegan al día 7.');
    expect(journeyHeadline(1, 4)).toBe('Se cierra 1 día: llegan al día 5.');
    expect(journeyHeadline(0, 4)).toBe('No se cierra ningún día.');
  });

  test('says where it stops and who could die, in the singular and the plural', () => {
    expect(journeyStopText({ day: 4, characterIds: ['b'] }, names)).toBe(
      'El viaje se para el día 4: Bruno podría morir.',
    );
    expect(journeyStopText({ day: 6, characterIds: ['a', 'b'] }, names)).toBe(
      'El viaje se para el día 6: Ana y Bruno podrían morir.',
    );
    expect(
      journeyStopText(
        { day: 6, characterIds: ['a', 'b', 'c'] },
        (id) => ({ a: 'Ana', b: 'Bea', c: 'Cris' })[id] as string,
      ),
    ).toBe('El viaje se para el día 6: Ana, Bea y Cris podrían morir.');
  });

  test('says the rations that go and whose they are', () => {
    expect(journeyRationsText([], names)).toBeNull();
    expect(journeyRationsText([{ fromId: 'a', count: 1 }], names)).toBe(
      'Se gasta 1 ración: 1 de Ana.',
    );
    expect(
      journeyRationsText(
        [
          { fromId: 'a', count: 3 },
          { fromId: 'b', count: 4 },
        ],
        names,
      ),
    ).toBe('Se gastan 7 raciones: 3 de Ana, 4 de Bruno.');
  });

  test('says what is lacking and from which day', () => {
    expect(journeyMissingText({ rations: 0, waterskins: 0, from: null })).toBeNull();
    expect(journeyMissingText({ rations: 3, waterskins: 1, from: 5 })).toBe(
      'Al grupo le faltan 3 raciones y 1 cantimplora llena desde el día 5.',
    );
  });

  test('says only what there is to say, in order', () => {
    const journey = {
      asked: 5,
      days: 3,
      stop: { day: 4, characterIds: ['b'] },
      rations: [{ fromId: 'a', count: 2 }],
      missing: { rations: 1, waterskins: 0, from: 5 },
      tired: [{ characterId: 'a', exhaustion: 1 }],
    };
    expect(journeyLines(journey, names)).toStrictEqual([
      { what: 'stop', text: 'El viaje se para el día 4: Bruno podría morir.' },
      { what: 'rations', text: 'Se gastan 2 raciones: 2 de Ana.' },
      { what: 'missing', text: 'Al grupo le faltan 1 ración desde el día 5.' },
      { what: 'tired', text: 'Llegan con cansancio: Ana 1.' },
    ]);
    expect(
      journeyLines(
        {
          ...journey,
          stop: null,
          rations: [],
          missing: { rations: 0, waterskins: 0, from: null },
          tired: [],
        },
        names,
      ),
    ).toStrictEqual([]);
  });

  test('says who arrives tired', () => {
    expect(tiredText([], names)).toBeNull();
    expect(
      tiredText(
        [
          { characterId: 'b', exhaustion: 2 },
          { characterId: 'a', exhaustion: 1 },
        ],
        names,
      ),
    ).toBe('Llegan con cansancio: Bruno 2, Ana 1.');
  });
});

describe('what the sheet says of food and water', () => {
  const view = (over: Partial<NeedsView> = {}): NeedsView => ({
    rations: 6,
    waterskins: { full: 1, total: 1 },
    daysWithoutFood: 0,
    hungerLevels: 0,
    thirstLevels: 0,
    ...over,
  });

  test('is the rations and the waterskin', () => {
    expect(needsBlockLines(view())).toStrictEqual(['Raciones: 6 · Cantimplora llena']);
    expect(needsBlockLines(view({ waterskins: { full: 0, total: 1 } }))).toStrictEqual([
      'Raciones: 6 · Cantimplora vacía',
    ]);
    expect(needsBlockLines(view({ waterskins: { full: 0, total: 0 } }))).toStrictEqual([
      'Raciones: 6 · Sin cantimplora',
    ]);
    expect(needsBlockLines(view({ waterskins: { full: 1, total: 3 } }))).toStrictEqual([
      'Raciones: 6 · Cantimploras llenas: 1 de 3',
    ]);
  });

  test('says the days without food, and what hunger and thirst hold back', () => {
    expect(needsBlockLines(view({ daysWithoutFood: 1 }))).toContain('Llevas 1 día sin comer.');
    expect(needsBlockLines(view({ daysWithoutFood: 2 }))).toContain('Llevas 2 días sin comer.');
    expect(needsBlockLines(view({ hungerLevels: 1 }))).toContain(
      'Parte de tu cansancio es de hambre: no bajará hasta que comas un día entero.',
    );
    expect(needsBlockLines(view({ thirstLevels: 1 }))).toContain(
      'Parte de tu cansancio es de sed: no bajará hasta que bebas todo lo que necesitas un día entero.',
    );
    expect(needsBlockLines(view())).toHaveLength(1);
  });
});
