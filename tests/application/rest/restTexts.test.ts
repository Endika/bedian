import { describe, expect, test } from 'vitest';
import type { RestError, RestMember } from '../../../src/application/rest/RestGateway';
import {
  blockedText,
  dayLabel,
  endDayLabel,
  memberText,
  restErrorMessage,
  restedText,
  restSeparator,
  restSummary,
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
  ...over,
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

describe('what the chat says', () => {
  const ana = { name: 'Ana', hp: 12, exhaustion: { from: 2, to: 1 }, wakes: false };

  test('of one person', () => {
    expect(restedText(ana)).toBe('Ana recupera 12 PG, cansancio 2 → 1');
    expect(restedText({ ...ana, hp: null, exhaustion: null })).toBe('Ana descansa');
    expect(restedText({ name: 'Bruno', hp: 9, exhaustion: null, wakes: true })).toBe(
      'Bruno se despierta con 1 PG',
    );
  });

  test('of the day', () => {
    expect(restSummary(2, [ana, { ...ana, name: 'Bruno', exhaustion: null }])).toBe(
      'Descanso largo del día 2. Ana recupera 12 PG, cansancio 2 → 1. Bruno recupera 12 PG.',
    );
    expect(restSummary(2, [])).toBe('Descanso largo del día 2.');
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
