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

export type RestForm = {
  plan: Plan;
  daysText: string;
  sleeps: boolean;
  interruptedOn: boolean;
  left: ReadonlySet<string>;
  conditions: DayConditions;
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

export type RestAsked = Trip & {
  journeying: boolean;
  badDays: boolean;
  interrupted: boolean;
  full: boolean;
};

export type RestOutlook = {
  rested: readonly RestMember[];
  /** Null when it can be made. */
  blocked: string | null;
  /** Empty when nobody could. */
  risk: string;
  journey: JourneyPreview | null;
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

const takesPart = ({ kind, short }: RestMember, full: boolean): boolean =>
  full ? kind === 'rests' || kind === 'wakes' : short.starts;

/** A dying one may be chosen, to be told it has to be seen to first. */
export const isSelectable = (member: RestMember, full: boolean): boolean =>
  full ? member.kind !== 'out' && member.kind !== 'unreadable' : takesPart(member, false);

const chosenOf = ({ left }: RestForm, { members }: RestPreview): RestMember[] =>
  members.filter((member) => member.chosen && !left.has(member.characterId));

const idsOf = (members: readonly RestMember[]): string[] =>
  members.map(({ characterId }) => characterId);

/** Null for everyone. */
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
  // A journey can go up to the risk without anybody accepting a death.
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
