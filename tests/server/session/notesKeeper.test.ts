import { describe, expect, test } from 'vitest';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { DEFAULT_LIMITS } from '../../../src/server/ai/budget';
import { createNotesKeeper } from '../../../src/server/session/notesKeeper';
import type { NotesClaim } from '../../../src/server/session/ports';
import { SUMMARY_ESTIMATE_MICROUSD } from '../../../src/server/session/summaryHandler';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { SCRIPTED_USAGE } from '../../fakes/scriptedTextModel';

const CLAIM: NotesClaim = {
  leaseId: 'lease',
  sessionId: 'session',
  notes: 'Antes.',
  fromSeq: 5,
  toSeq: 40,
};

function setup(options: { claim?: NotesClaim | null; text?: string | null; down?: boolean } = {}) {
  const claims: unknown[][] = [];
  const loads: unknown[][] = [];
  const written: unknown[] = [];
  const finished: unknown[][] = [];
  const logs: string[] = [];
  const reserver = createFakeSpendReserver();
  const keep = createNotesKeeper<string>({
    store: {
      claim: async (...args) => {
        claims.push(args);
        if (options.down) throw new Error('down');
        return options.claim === undefined ? CLAIM : options.claim;
      },
      finish: async (...args) => {
        finished.push(args);
      },
    },
    lines: {
      load: async (...args) => {
        loads.push(args);
        return ['Una línea.'];
      },
    },
    leaseSeconds: 150,
    write: async (model, input) => {
      written.push(input);
      await model.complete({ system: 's', user: 'u' });
      return options.text === undefined ? 'Después.' : options.text;
    },
    model: {
      complete: async () => ({
        ok: true,
        text: 'x',
        usage: { ...SCRIPTED_USAGE, model: 'eu.anthropic.claude-sonnet-4-6' },
      }),
    },
    reserver,
    clock: { now: () => new Date('2027-01-01T00:00:00Z') },
    budget: DEFAULT_LIMITS,
    prices: PRICES,
    log: (code) => logs.push(code),
  });
  return { keep, claims, loads, written, finished, logs, reserver };
}

describe('the notes of the open session', () => {
  test('add what was said since, as the game master read it, on the budget of the owner', async () => {
    const { keep, claims, loads, written, finished, logs, reserver } = setup();
    await keep('owner', 'campaign');
    expect(claims).toStrictEqual([['campaign', 150]]);
    expect(loads).toStrictEqual([['campaign', 5, 40, 'gm']]);
    expect(written).toStrictEqual([{ notes: 'Antes.', lines: ['Una línea.'] }]);
    expect(finished).toStrictEqual([[CLAIM, 'Después.']]);
    expect(logs).toStrictEqual([]);
    expect(reserver.bookings).toMatchObject([
      { userId: 'owner', campaignId: 'campaign', microusd: SUMMARY_ESTIMATE_MICROUSD },
    ]);
  });

  test('are left alone when there is nothing to do', async () => {
    const { keep, loads, finished, logs } = setup({ claim: null });
    await keep('owner', 'campaign');
    expect([loads, finished, logs]).toStrictEqual([[], [], []]);
  });

  test('stay as they were when the model does not write them', async () => {
    const { keep, finished, logs } = setup({ text: null });
    await keep('owner', 'campaign');
    expect(finished).toStrictEqual([]);
    expect(logs).toStrictEqual(['notes_failed']);
  });

  test('never throw', async () => {
    const { keep, logs } = setup({ down: true });
    await keep('owner', 'campaign');
    expect(logs).toStrictEqual(['notes_threw']);
  });
});
