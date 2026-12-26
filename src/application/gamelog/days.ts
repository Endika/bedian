import type { SessionStep } from './GameEvent';
import type { TimelineEntry } from './timeline';

export type ChatItem =
  { kind: 'day'; key: string; label: string } | { kind: 'line'; key: string; entry: TimelineEntry };

const LOCALE = 'es';
const DAY_MS = 24 * 60 * 60 * 1000;

const dayFormat = (zone: string | undefined, year: boolean) =>
  new Intl.DateTimeFormat(LOCALE, {
    timeZone: zone,
    day: 'numeric',
    month: 'long',
    ...(year ? { year: 'numeric' } : {}),
  });

type Day = { year: number; month: number; day: number };

function dayOf(date: Date, zone: string | undefined): Day {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)])) as Record<
    keyof Day,
    number
  >;
  return { year: value.year, month: value.month, day: value.day };
}

const keyOf = ({ year, month, day }: Day): string => `${year}-${month}-${day}`;

function before({ year, month, day }: Day): Day {
  const previous = new Date(Date.UTC(year, month - 1, day) - DAY_MS);
  return {
    year: previous.getUTCFullYear(),
    month: previous.getUTCMonth() + 1,
    day: previous.getUTCDate(),
  };
}

export function dayLabel(iso: string, now: Date, zone?: string): string {
  const date = new Date(iso);
  const day = dayOf(date, zone);
  const today = dayOf(now, zone);
  if (keyOf(day) === keyOf(today)) return 'Hoy';
  if (keyOf(day) === keyOf(before(today))) return 'Ayer';
  return dayFormat(zone, day.year !== today.year).format(date);
}

export function withDays(
  entries: readonly TimelineEntry[],
  now: Date,
  zone?: string,
): readonly ChatItem[] {
  const items: ChatItem[] = [];
  let current: string | undefined;
  for (const entry of entries) {
    const day = keyOf(dayOf(new Date(entry.line.createdAt), zone));
    if (day !== current) {
      current = day;
      items.push({
        kind: 'day',
        key: `day:${day}`,
        label: dayLabel(entry.line.createdAt, now, zone),
      });
    }
    items.push({ kind: 'line', key: entry.key, entry });
  }
  return items;
}

export function sessionLabel(
  line: { step: SessionStep; number: number; createdAt: string },
  now: Date,
  zone?: string,
): string {
  if (line.step === 'end') return `Fin de la sesión ${line.number}`;
  const date = new Date(line.createdAt);
  const otherYear = dayOf(date, zone).year !== dayOf(now, zone).year;
  return `Sesión ${line.number} · ${dayFormat(zone, otherYear).format(date)}`;
}

export function fullStamp(iso: string, zone?: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(LOCALE, {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${dayFormat(zone, true).format(date)}, ${time}`;
}
