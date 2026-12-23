import { MAX_JOURNEY_DAYS } from '../../domain/mechanics/RestPolicy';
import {
  type DayConditions,
  type JourneyPreview,
  ORDINARY_DAY,
  type RestMember,
  type RestPreview,
  type RestRequest,
  type Trip,
} from './RestGateway';
import { blockedText, type Plan, riskOf } from './restTexts';

/** What the person has filled in, as it stands on the screen. */
export type RestForm = {
  plan: Plan;
  daysText: string;
  sleeps: boolean;
  interruptedOn: boolean;
  /** Who is left out of the rest. */
  left: ReadonlySet<string>;
  conditions: DayConditions;
  /** Whether the person accepts that somebody may die. */
  confirmed: boolean;
};

export const BLANK_FORM: RestForm = {
  plan: 'long',
  daysText: '3',
  sleeps: true,
  interruptedOn: false,
  left: new Set(),
  conditions: ORDINARY_DAY,
  confirmed: false,
};

/** The rest that the form asks for. */
export type RestAsked = Trip & {
  journeying: boolean;
  /** Whether the days typed are not a day count a journey can have. */
  badDays: boolean;
  interrupted: boolean;
  /** Whether it is a whole night, with what a night costs and gives. */
  full: boolean;
};

/** What the rest comes to with what the server says of it. */
export type RestOutlook = {
  rested: readonly RestMember[];
  /** Why it cannot be made with who is chosen, or null. */
  blocked: string | null;
  /** Who could die, or empty when nobody could. */
  risk: string;
  journey: JourneyPreview | null;
  /** The days that go by. */
  going: number;
  /** Whether it goes only as far as it is safe. */
  stopped: boolean;
  accepting: boolean;
  ready: boolean;
};

const daysOf = (text: string): number | null => {
  const days = Number(text);
  return Number.isInteger(days) && days >= 1 && days <= MAX_JOURNEY_DAYS ? days : null;
};

export function restAsked({ plan, daysText, sleeps, interruptedOn }: RestForm): RestAsked {
  const journeying = plan === 'journey';
  const days = journeying ? daysOf(daysText) : 1;
  const kind = journeying && !sleeps ? 'sleepless' : plan === 'short' ? 'short' : 'long';
  const interrupted = interruptedOn && !journeying;
  return {
    kind,
    days: days ?? 1,
    journeying,
    badDays: days === null,
    interrupted,
    full: kind !== 'short' && !interrupted,
  };
}

/** Whether a member can be part of the rest: a whole night is for all but the dead and the unreadable. */
const takesPart = ({ kind, short }: RestMember, full: boolean): boolean =>
  full ? kind === 'rests' || kind === 'wakes' : short?.starts === true;

/** Whether a member may be chosen at all; one that is dying may be, to be told that it has to be seen to first. */
export const isSelectable = (member: RestMember, full: boolean): boolean =>
  full ? member.kind !== 'out' && member.kind !== 'unreadable' : takesPart(member, false);

/** Whether the server knows short rests: it says what each member would do in one. */
export const knowsShort = ({ members }: RestPreview): boolean =>
  members.every(({ short }) => short !== null);

const chosenOf = ({ left }: RestForm, { members }: RestPreview): RestMember[] =>
  members.filter((member) => member.chosen && !left.has(member.characterId));

const idsOf = (members: readonly RestMember[]): string[] =>
  members.map(({ characterId }) => characterId);

/** Who the food, the water and the sleep are worked out for: null for everyone, unless somebody is left out. */
export function askedFor(form: RestForm, preview: RestPreview | null): string[] | null {
  if (preview === null || form.left.size === 0) return null;
  const ids = idsOf(chosenOf(form, preview).filter((member) => takesPart(member, true)));
  return ids.length === 0 ? null : ids;
}

export function restOutlook(form: RestForm, preview: RestPreview): RestOutlook {
  const { full, journeying, days, badDays } = restAsked(form);
  const chosen = chosenOf(form, preview);
  const rested = chosen.filter((member) => takesPart(member, full));
  const blocked = full ? blockedText(chosen) : null;
  const journey = journeying ? preview.journey : null;
  const risk = full ? riskOf(preview.needs, preview.sleep, journey) : '';
  const accepting = risk !== '' && form.confirmed;
  // A journey that stops before the risk can go as far as that without anybody accepting a death.
  const safeDays = journey !== null && journey.stop !== null ? journey.days : 0;
  const stopped = !accepting && safeDays > 0;
  return {
    rested,
    blocked,
    risk,
    journey,
    going: stopped ? safeDays : days,
    stopped,
    accepting,
    ready:
      blocked === null && rested.length > 0 && !badDays && (risk === '' || stopped || accepting),
  };
}

export function restRequest(
  form: RestForm,
  preview: RestPreview,
  { campaignId, requestKey }: Pick<RestRequest, 'campaignId' | 'requestKey'>,
): RestRequest {
  const { kind, interrupted } = restAsked(form);
  const { rested, going, accepting } = restOutlook(form, preview);
  return {
    campaignId,
    requestKey,
    day: preview.day,
    characterIds: form.left.size === 0 ? null : idsOf(rested),
    kind,
    days: going,
    interrupted,
    conditions: preview.needs?.mode === 'count' ? form.conditions : ORDINARY_DAY,
    confirmDeaths: accepting,
  };
}
