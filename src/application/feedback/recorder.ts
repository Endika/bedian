import { isObject } from '../../domain/shared/schema';

const MAX_CALLS = 25;
const MAX_ERRORS = 10;
const MAX_LINES = 30;
const MAX_ERROR_LENGTH = 300;

export type SeenCall = {
  at: string;
  /** Without the ids of its query. */
  what: string;
  action: string | null;
  /** 0 when no answer came. */
  status: number;
  ms: number;
  error: string | null;
};

export type SeenError = { at: string; text: string };

/** The answers are kept as they came, so nothing the server did not send to this person can be here. */
export type Seen = {
  calls: readonly SeenCall[];
  errors: readonly SeenError[];
  campaignId: string | null;
  board: unknown;
  combat: unknown;
  /** The newest last. */
  lines: readonly Record<string, unknown>[];
};

export type Recorder = {
  /** The same fetch, remembering the last calls. */
  watch(fetch: typeof globalThis.fetch): typeof globalThis.fetch;
  failed(error: unknown): void;
  seen(): Seen;
};

const NOTHING = { campaignId: null, board: null, combat: null, lines: [] };

const textOf = (value: unknown): string | null => (typeof value === 'string' ? value : null);

const last = <T>(list: readonly T[], item: T, most: number): T[] => [...list, item].slice(-most);

function parsed(text: unknown): unknown {
  try {
    return JSON.parse(String(text));
  } catch {
    return null;
  }
}

function joined(known: readonly Record<string, unknown>[], rows: readonly unknown[]) {
  const bySeq = new Map(known.map((line) => [line.seq, line]));
  for (const row of rows) if (isObject(row)) bySeq.set(row.seq, row);
  return [...bySeq.values()].sort((a, b) => Number(a.seq) - Number(b.seq)).slice(-MAX_LINES);
}

export function createRecorder(clock: { now(): Date }): Recorder {
  let calls: readonly SeenCall[] = [];
  let errors: readonly SeenError[] = [];
  let table: Omit<Seen, 'calls' | 'errors'> = NOTHING;

  const at = (campaignId: string | null) => {
    if (campaignId !== null && campaignId !== table.campaignId) table = { ...NOTHING, campaignId };
  };

  const keep = (url: URL, sent: unknown, answer: unknown) => {
    if (url.pathname.endsWith('/rest/v1/game_events') && Array.isArray(answer)) {
      at(url.searchParams.get('campaign_id')?.replace('eq.', '') ?? null);
      table = { ...table, lines: joined(table.lines, answer) };
    } else if (url.pathname.endsWith('/combat/view')) {
      at(isObject(sent) ? textOf(sent.campaignId) : null);
      table = { ...table, combat: answer };
    } else if (url.pathname.endsWith('/board/view-as')) {
      table = { ...table, board: answer };
    }
  };

  const note = (call: SeenCall) => {
    calls = last(calls, call, MAX_CALLS);
  };

  return {
    watch: (fetch) => async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      // What is said to sign in never enters here.
      if (url.pathname.includes('/auth/')) return fetch(input, init);
      const started = clock.now();
      const sent = parsed(init?.body);
      const call = {
        at: started.toISOString(),
        what: url.pathname,
        action: isObject(sent) ? textOf(sent.action) : null,
      };
      const ms = () => clock.now().getTime() - started.getTime();
      try {
        const response = await fetch(input, init);
        const answer = parsed(await response.clone().text());
        const error = isObject(answer) ? textOf(answer.error) : null;
        note({ ...call, status: response.status, ms: ms(), error });
        if (response.ok) keep(url, sent, answer);
        return response;
      } catch (error) {
        note({ ...call, status: 0, ms: ms(), error: null });
        throw error;
      }
    },
    failed: (error) => {
      errors = last(
        errors,
        { at: clock.now().toISOString(), text: String(error).slice(0, MAX_ERROR_LENGTH) },
        MAX_ERRORS,
      );
    },
    seen: () => ({ calls, errors, ...table }),
  };
}
