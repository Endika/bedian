import { describe, expect, test } from 'vitest';
import {
  type JourneyPreview,
  ORDINARY_DAY,
  type RestMember,
  type RestPreview,
} from '../../../src/application/rest/RestGateway';
import {
  askedFor,
  BLANK_FORM,
  isSelectable,
  knowsShort,
  type RestForm,
  restAsked,
  restOutlook,
  restRequest,
} from '../../../src/application/rest/restForm';

const member = (characterId: string, over: Partial<RestMember> = {}): RestMember => ({
  characterId,
  name: characterId,
  kind: 'rests',
  chosen: true,
  hitPoints: null,
  temporaryHitPoints: null,
  exhaustion: null,
  dice: null,
  short: { starts: true, dice: [] },
  ...over,
});

const preview = (over: Partial<RestPreview> = {}): RestPreview => ({
  day: 4,
  members: [
    member('ana'),
    member('bran', { kind: 'wakes', short: { starts: false, dice: [] } }),
    member('muerta', { kind: 'out', short: { starts: false, dice: [] } }),
    member('ilegible', { kind: 'unreadable', short: null }),
    member('fuera', { chosen: false }),
  ],
  needs: null,
  sleep: null,
  journey: null,
  ...over,
});

const journey = (over: Partial<JourneyPreview> = {}): JourneyPreview => ({
  asked: 3,
  days: 3,
  stop: null,
  rations: [],
  missing: { rations: 0, waterskins: 0, from: null },
  tired: [],
  ...over,
});

const deadlyNight = preview({
  sleep: { on: true, diners: [{ characterId: 'ana', save: null, fate: 'diesIfSaveFails' }] },
});

const form = (over: Partial<RestForm> = {}): RestForm => ({ ...BLANK_FORM, ...over });
const outlook = (over: Partial<RestForm> = {}, read = preview()) => restOutlook(form(over), read);
const names = (members: readonly RestMember[]) => members.map(({ name }) => name);

describe('what the form asks for', () => {
  const asked = { days: 1, journeying: false, badDays: false, interrupted: false };

  test('is a whole night at first, whatever days are written for a journey', () => {
    expect(restAsked(form())).toStrictEqual({ ...asked, kind: 'long', full: true });
    expect(restAsked(form({ sleeps: false })).kind).toBe('long');
  });

  test('is a short rest, or a long one cut off, with nothing of a whole night', () => {
    expect(restAsked(form({ plan: 'short' }))).toStrictEqual({
      ...asked,
      kind: 'short',
      full: false,
    });
    expect(restAsked(form({ interruptedOn: true }))).toStrictEqual({
      ...asked,
      kind: 'long',
      interrupted: true,
      full: false,
    });
  });

  test('is a journey with or without sleep, which nothing interrupts', () => {
    const plan = { plan: 'journey', interruptedOn: true } as const;
    const trip = { ...asked, days: 3, journeying: true, full: true };
    expect(restAsked(form(plan))).toStrictEqual({ ...trip, kind: 'long' });
    expect(restAsked(form({ ...plan, sleeps: false }))).toStrictEqual({
      ...trip,
      kind: 'sleepless',
    });
  });

  test.each([
    ['1', 1, false],
    ['30', 30, false],
    ['0', 1, true],
    ['31', 1, true],
    ['1.5', 1, true],
    ['', 1, true],
  ])('reads "%s" days as %i', (daysText, days, badDays) => {
    expect(restAsked(form({ plan: 'journey', daysText }))).toMatchObject({ days, badDays });
  });
});

test('nobody dead or unreadable may be chosen for a night, and for an hour only who can start it', () => {
  const pick = (full: boolean) => names(preview().members.filter((one) => isSelectable(one, full)));
  expect(pick(true)).toStrictEqual(['ana', 'bran', 'fuera']);
  expect(pick(false)).toStrictEqual(['ana', 'fuera']);
});

test('the server knows short rests when it says what one is for every member', () => {
  expect(knowsShort(preview())).toBe(false);
  expect(knowsShort(preview({ members: [member('ana')] }))).toBe(true);
});

describe('who the night is worked out for', () => {
  test('is everyone until somebody is left out', () => {
    expect(askedFor(form(), preview())).toBeNull();
    expect(askedFor(form({ left: new Set(['bran']) }), null)).toBeNull();
  });

  test('is then whoever stays and can rest, and everyone when that is nobody', () => {
    expect(askedFor(form({ left: new Set(['bran']) }), preview())).toStrictEqual(['ana']);
    expect(askedFor(form({ left: new Set(['ana']) }), preview())).toStrictEqual(['bran']);
    expect(askedFor(form({ left: new Set(['bran', 'ana']) }), preview())).toBeNull();
  });
});

describe('what the rest comes to', () => {
  test('is for those chosen that can take part, a night or an hour', () => {
    expect(names(outlook().rested)).toStrictEqual(['ana', 'bran']);
    expect(names(outlook({ plan: 'short' }).rested)).toStrictEqual(['ana']);
    expect(outlook()).toMatchObject({ blocked: null, risk: '', going: 1, ready: true });
  });

  test('cannot be made with nobody, nor for days that are not a count', () => {
    expect(outlook({ left: new Set(['ana', 'bran']) }).ready).toBe(false);
    expect(outlook({ plan: 'journey', daysText: 'x' }).ready).toBe(false);
  });

  test('is blocked by who is dying in a night, not in an hour', () => {
    const read = preview({ members: [member('ana'), member('bran', { kind: 'refused' })] });
    expect(outlook({}, read)).toMatchObject({
      blocked: 'Primero hay que estabilizar a bran.',
      ready: false,
    });
    expect(outlook({ plan: 'short' }, read)).toMatchObject({ blocked: null, ready: true });
  });

  test('waits for the person to accept a death, which only a whole night risks', () => {
    expect(outlook({}, deadlyNight)).toMatchObject({ risk: 'ana', accepting: false, ready: false });
    expect(outlook({ confirmed: true }, deadlyNight)).toMatchObject({
      accepting: true,
      ready: true,
    });
    expect(outlook({ plan: 'short', confirmed: true }, deadlyNight)).toMatchObject({
      risk: '',
      accepting: false,
    });
  });

  describe('of a journey', () => {
    const on = (days: number) =>
      preview({ journey: journey({ days, stop: { day: 4 + days, characterIds: ['ana'] } }) });

    test('goes on for the days asked when nothing stops it', () => {
      const read = preview({ journey: journey() });
      expect(outlook({ plan: 'journey' }, read)).toMatchObject({
        journey: read.journey,
        going: 3,
        stopped: false,
        ready: true,
      });
      expect(outlook({}, read).journey).toBeNull();
    });

    test('goes only as far as it is safe, or all the way once a death is accepted', () => {
      expect(outlook({ plan: 'journey' }, on(2))).toMatchObject({
        going: 2,
        stopped: true,
        ready: true,
      });
      expect(outlook({ plan: 'journey', confirmed: true }, on(2))).toMatchObject({
        going: 3,
        stopped: false,
        accepting: true,
      });
    });

    test('does not start when the first night is the risk', () => {
      expect(outlook({ plan: 'journey' }, on(0))).toMatchObject({
        going: 3,
        stopped: false,
        ready: false,
      });
    });
  });
});

describe('the request', () => {
  const ids = { campaignId: 'c', requestKey: 'k' };
  const conditions = { ...ORDINARY_DAY, foodHere: true };

  test('is for everyone, with the ordinary day of a table that counts nothing', () => {
    expect(restRequest(form({ conditions }), preview(), ids)).toStrictEqual({
      ...ids,
      day: 4,
      characterIds: null,
      kind: 'long',
      days: 1,
      interrupted: false,
      conditions: ORDINARY_DAY,
      confirmDeaths: false,
    });
  });

  test('says who stays when somebody is left out, what the day was like and what was accepted', () => {
    const read: RestPreview = {
      ...deadlyNight,
      needs: {
        mode: 'count',
        foodHere: true,
        waterNear: true,
        missing: { rations: 0, waterskins: 0 },
        diners: [],
      },
    };
    expect(
      restRequest(form({ conditions, confirmed: true, left: new Set(['bran']) }), read, ids),
    ).toMatchObject({ characterIds: ['ana'], conditions, confirmDeaths: true });
    expect(restRequest(form(), preview({ needs: { mode: 'off' } }), ids).conditions).toStrictEqual(
      ORDINARY_DAY,
    );
  });
});
