import { describe, expect, test } from 'vitest';
import {
  cutSummary,
  MAX_CALLS_AT_ONCE,
  MAX_PARTS,
  PART_CHARS,
  partsOf,
  SUMMARY_LIMIT,
  summariseSession,
} from '../../../src/application/ai/sessionSummary';
import { LINE_LIMIT, type SessionLine } from '../../../src/application/ai/sessionTranscript';
import type { TextModel, TextRequest, TextResult } from '../../../src/application/ai/TextModel';
import { createScriptedTextModel } from '../../fakes/scriptedTextModel';
import { COMBAT, ID, line, TWIN } from './sessionLines';

const say = (seq: number, text: string, options = {}): SessionLine =>
  line(seq, { kind: 'message', style: 'speech', text }, options);

describe('partsOf', () => {
  test('is empty for no lines', () => {
    expect(partsOf([])).toStrictEqual([]);
  });

  test('keeps the lines in order in one part while they fit', () => {
    expect(partsOf(['a', 'b', 'c'])).toStrictEqual([['a', 'b', 'c']]);
  });

  test('closes a part when the next line, with its line break, would pass the size', () => {
    const base = 'x'.repeat(PART_CHARS - 3);
    expect(partsOf([base, 'a'])).toStrictEqual([[base, 'a']]);
    expect(partsOf([base, 'ab'])).toStrictEqual([[base], ['ab']]);
  });

  test('a line that alone passes the size has a part of its own', () => {
    const huge = 'x'.repeat(PART_CHARS + 5);
    expect(partsOf(['a', huge, 'b'])).toStrictEqual([['a'], [huge], ['b']]);
    expect(partsOf([huge])).toStrictEqual([[huge]]);
  });

  test('starts the count of the next part afresh', () => {
    const half = 'x'.repeat(PART_CHARS / 2 - 1);
    expect(partsOf([half, half, half, half])).toStrictEqual([
      [half, half],
      [half, half],
    ]);
  });
});

describe('cutSummary', () => {
  test('leaves a summary within the limit as it is, and one of exactly the limit', () => {
    expect(cutSummary('Una frase.')).toBe('Una frase.');
    const exact = 'a'.repeat(SUMMARY_LIMIT);
    expect(cutSummary(exact)).toBe(exact);
  });

  test('cuts a longer one at the end of its last whole sentence', () => {
    const text = `Primera frase. Segunda frase! ${'b'.repeat(SUMMARY_LIMIT)}`;
    expect(cutSummary(text)).toBe('Primera frase. Segunda frase!');
  });

  test('a sentence that ends right at the limit is kept whole', () => {
    const text = `${'a'.repeat(SUMMARY_LIMIT - 1)}.${' resto'}`;
    expect(cutSummary(text)).toBe(`${'a'.repeat(SUMMARY_LIMIT - 1)}.`);
  });

  test('with no sentence to cut at, cuts at the last whole word and says so', () => {
    const words = `${'palabra '.repeat(Math.ceil(SUMMARY_LIMIT / 8) + 5)}`.trim();
    const cut = cutSummary(words);
    expect(cut.endsWith('palabra…')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(SUMMARY_LIMIT);
    expect(cut).not.toMatch(/ {2}/);
  });

  test('drops the word that was cut in the middle, with all the space before it', () => {
    const head = `${'a'.repeat(SUMMARY_LIMIT - 8)} b   cd`;
    expect(cutSummary(`${head}e f`)).toBe(`${'a'.repeat(SUMMARY_LIMIT - 8)} b…`);
  });

  test('cuts by letters, never through the middle of one', () => {
    const cut = cutSummary('😀 '.repeat(SUMMARY_LIMIT));
    expect(cut).toBe(`${'😀 '.repeat(SUMMARY_LIMIT / 2 - 1)}😀…`);
  });

  test('recognises ? and ! and . as ends, and needs a space or the end after them', () => {
    const long = ' x'.repeat(SUMMARY_LIMIT);
    expect(cutSummary(`¿Qué pasó? ${long}`)).toBe('¿Qué pasó?');
    expect(cutSummary(`3.5 metros ${long}`).startsWith('3.5')).toBe(true);
    expect(cutSummary(`3.5 metros ${long}`)).not.toBe('3.');
  });
});

/** Lines of exactly the longest a line is told: `LINES_PER_PART` of them make a part, and one more makes another. */
const LINES_PER_PART = Math.floor(PART_CHARS / (LINE_LIMIT + 1));
const bulk = (count: number): SessionLine[] =>
  Array.from({ length: count }, (_, index) =>
    say(index + 1, 'x'.repeat(LINE_LIMIT - 'Aldara dice: '.length)),
  );

const GROUP_LINE = say(1, 'Hola a todos');
const SECRET = line(
  2,
  { kind: 'narration', text: 'El posadero es el espía', speaker: null },
  { visibility: 'gm', actor: { kind: 'ai_gm' }, author: null },
);

function recorder(answers: (request: TextRequest, index: number) => TextResult): TextModel & {
  requests: TextRequest[];
} {
  const requests: TextRequest[] = [];
  return {
    requests,
    async complete(request) {
      requests.push(request);
      return answers(request, requests.length - 1);
    },
  };
}

const ok = (text: string): TextResult => ({
  ok: true,
  text,
  usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, model: 'm' },
});

/** Answers each call with a summary that names who it was written for, by the first line of the prompt. */
const echo = (request: TextRequest): TextResult =>
  ok(
    request.system.includes('You write for the players')
      ? 'Resumen del grupo.'
      : 'Resumen del máster.',
  );

describe('summariseSession', () => {
  test('writes two summaries in two calls, one for each reader', async () => {
    const model = recorder(echo);
    const outcome = await summariseSession(
      { model },
      { group: [GROUP_LINE], gm: [GROUP_LINE, SECRET] },
    );
    expect(outcome).toStrictEqual({
      ok: true,
      summary: 'Resumen del grupo.',
      summaryGm: 'Resumen del máster.',
    });
    expect(model.requests).toHaveLength(2);
  });

  test('the call for the group is sent only the lines for everyone: never a secret, in any word of the text', async () => {
    const model = recorder(echo);
    await summariseSession({ model }, { group: [GROUP_LINE, SECRET], gm: [GROUP_LINE, SECRET] });
    const forGroup = model.requests.find((request) =>
      request.system.includes('write for the players'),
    );
    expect(forGroup).toBeDefined();
    expect(forGroup).toStrictEqual({
      system: expect.stringContaining('You write for the players.'),
      user: '# The session\n"Aldara dice: Hola a todos"',
    });
    expect(JSON.stringify(forGroup)).not.toContain('espía');
  });

  test('the call for the game master is sent everything, and is a call of its own', async () => {
    const model = recorder(echo);
    await summariseSession({ model }, { group: [GROUP_LINE], gm: [GROUP_LINE, SECRET] });
    const forGm = model.requests.find((request) =>
      request.system.includes('write for the game master'),
    );
    expect(forGm?.user).toBe(
      '# The session\n"Aldara dice: Hola a todos"\n"Máster narra: El posadero es el espía"',
    );
    expect(model.requests.filter((request) => request.user.includes('espía'))).toHaveLength(1);
  });

  test('the text of the game master is never given to the call of the group, whatever order they come in', async () => {
    const model = recorder((request) =>
      ok(request.user.includes('espía') ? 'El posadero es el espía.' : 'Nada raro.'),
    );
    const outcome = await summariseSession(
      { model },
      { group: [GROUP_LINE], gm: [GROUP_LINE, SECRET] },
    );
    expect(outcome).toStrictEqual({
      ok: true,
      summary: 'Nada raro.',
      summaryGm: 'El posadero es el espía.',
    });
  });

  test('a twin line counts once for each reader, and a sealed roll that was not opened never reaches the group', async () => {
    const down = (seq: number, name: string, visibility: 'all' | 'gm') =>
      line(
        seq,
        { kind: 'combat_effect', what: 'down', who: { tokenId: ID, name }, twin: TWIN },
        { visibility },
      );
    const sealed = line(5, {
      kind: 'roll',
      rollId: COMBAT,
      spec: '1d20',
      purpose: 'detectar la trampa',
      sealed: true,
      hidden: 'gm',
    });
    const lines = [down(3, 'Capitán Vex', 'gm'), down(4, 'Encapuchado', 'all'), sealed];
    const model = recorder(echo);
    await summariseSession({ model }, { group: lines, gm: lines });
    const [forGroup, forGm] = ['players', 'game master'].map(
      (who) =>
        model.requests.find((request) => request.system.includes(`write for the ${who}`))?.user,
    );
    expect(forGroup).toBe('# The session\n"Encapuchado cae"');
    expect(forGm).toBe(
      '# The session\n"Capitán Vex cae"\n"Aldara tira 1d20 en secreto (detectar la trampa)"',
    );
  });

  test('a reader with nothing to read gets no call and no text', async () => {
    const model = recorder(echo);
    const outcome = await summariseSession({ model }, { group: [], gm: [SECRET] });
    expect(outcome).toStrictEqual({ ok: true, summary: null, summaryGm: 'Resumen del máster.' });
    expect(model.requests).toHaveLength(1);
  });

  test('a session in which nothing was said makes no call at all', async () => {
    const model = recorder(echo);
    const start = line(1, { kind: 'session', step: 'start', number: 1 });
    expect(await summariseSession({ model }, { group: [start], gm: [start] })).toStrictEqual({
      ok: true,
      summary: null,
      summaryGm: null,
    });
    expect(model.requests).toHaveLength(0);
  });

  test('a long session is summarised in parts and then joined, the parts in order', async () => {
    const model = recorder((request) =>
      ok(
        request.user.startsWith('# The summaries')
          ? 'Unidos.'
          : `Parte ${request.user.split('\n')[0]}.`,
      ),
    );
    const outcome = await summariseSession(
      { model },
      { group: bulk(LINES_PER_PART * 2 + 1), gm: [] },
    );
    expect(outcome).toStrictEqual({ ok: true, summary: 'Unidos.', summaryGm: null });
    expect(model.requests).toHaveLength(4);
    expect(model.requests.slice(0, 3).map((request) => request.user.split('\n')[0])).toStrictEqual([
      '# Part 1 of 3 of the session, summarise only this part',
      '# Part 2 of 3 of the session, summarise only this part',
      '# Part 3 of 3 of the session, summarise only this part',
    ]);
    expect(model.requests[3]?.user).toContain(
      '"Parte # Part 1 of 3 of the session, summarise only this part."\n"Parte # Part 2 of 3 of the session, summarise only this part."\n"Parte # Part 3 of 3 of the session, summarise only this part."',
    );
  });

  test('a session of exactly the most parts is summarised, and one more part is refused before any call', async () => {
    const fits = recorder(echo);
    const whole = await summariseSession(
      { model: fits },
      { group: bulk(LINES_PER_PART * MAX_PARTS), gm: [] },
    );
    expect(whole.ok).toBe(true);
    expect(fits.requests).toHaveLength(MAX_PARTS + 1);

    for (const input of [
      { group: bulk(LINES_PER_PART * MAX_PARTS + 1), gm: [] },
      { group: [], gm: bulk(LINES_PER_PART * MAX_PARTS + 1) },
    ]) {
      const refused = recorder(echo);
      expect(await summariseSession({ model: refused }, input)).toStrictEqual({
        ok: false,
        error: 'too_long',
      });
      expect(refused.requests).toHaveLength(0);
    }
  });

  test('a summary that comes back too long is cut', async () => {
    const model = recorder(() => ok(`Corta. ${'b'.repeat(SUMMARY_LIMIT)}`));
    const outcome = await summariseSession({ model }, { group: [GROUP_LINE], gm: [] });
    expect(outcome).toStrictEqual({ ok: true, summary: 'Corta.', summaryGm: null });
  });

  test('a summary is trimmed, and a blank one is an invalid reply', async () => {
    const padded = recorder(() => ok('  Hola.\n'));
    expect(
      await summariseSession({ model: padded }, { group: [GROUP_LINE], gm: [] }),
    ).toStrictEqual({
      ok: true,
      summary: 'Hola.',
      summaryGm: null,
    });
    const blank = recorder(() => ok(' \n '));
    expect(await summariseSession({ model: blank }, { group: [GROUP_LINE], gm: [] })).toStrictEqual(
      {
        ok: false,
        error: 'invalid_reply',
      },
    );
  });

  test('if a call of either reader fails, there is no summary at all, with the reason and the cap it hit', async () => {
    const failFor = (who: string) =>
      recorder(
        (request): TextResult =>
          request.system.includes(who)
            ? { ok: false, error: 'out_of_budget', scope: 'daily' }
            : ok('Bien.'),
      );
    for (const who of ['write for the players', 'write for the game master']) {
      expect(
        await summariseSession({ model: failFor(who) }, { group: [GROUP_LINE], gm: [GROUP_LINE] }),
      ).toStrictEqual({ ok: false, error: 'out_of_budget', scope: 'daily' });
    }
    const plain = recorder((): TextResult => ({ ok: false, error: 'timeout' }));
    expect(await summariseSession({ model: plain }, { group: [GROUP_LINE], gm: [] })).toStrictEqual(
      {
        ok: false,
        error: 'timeout',
      },
    );
  });

  test('if a part fails, the parts are not joined', async () => {
    const model = recorder(
      (_, index): TextResult => (index === 1 ? { ok: false, error: 'unavailable' } : ok('Bien.')),
    );
    expect(
      await summariseSession({ model }, { group: bulk(LINES_PER_PART + 1), gm: [] }),
    ).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(model.requests).toHaveLength(2);
  });

  describe('the time and the rate of the calls', () => {
    const later = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    const longest = {
      group: bulk(LINES_PER_PART * MAX_PARTS),
      gm: bulk(LINES_PER_PART * MAX_PARTS),
    };

    test('no more than four calls are in flight at once, for both readers together', async () => {
      let inFlight = 0;
      let most = 0;
      const requests: TextRequest[] = [];
      const model: TextModel = {
        async complete(request) {
          requests.push(request);
          inFlight += 1;
          most = Math.max(most, inFlight);
          await later();
          inFlight -= 1;
          return ok('Bien.');
        },
      };
      const outcome = await summariseSession({ model }, longest);
      expect(outcome).toStrictEqual({ ok: true, summary: 'Bien.', summaryGm: 'Bien.' });
      expect(MAX_CALLS_AT_ONCE).toBe(4);
      expect(most).toBe(4);
      expect(requests).toHaveLength(MAX_PARTS * 2 + 2);
      expect(MAX_PARTS * 2 + 2).toBe(14);
    });

    test('once a part has failed, the ones that have not gone out do not', async () => {
      const requests: TextRequest[] = [];
      const model: TextModel = {
        async complete(request) {
          const index = requests.push(request);
          await later();
          return index === 1 ? { ok: false, error: 'out_of_budget', scope: 'daily' } : ok('Bien.');
        },
      };
      expect(await summariseSession({ model }, longest)).toStrictEqual({
        ok: false,
        error: 'out_of_budget',
        scope: 'daily',
      });
      expect(requests).toHaveLength(4);
    });

    test('a failure of one reader stops the other one too, and is the reason given', async () => {
      const requests: TextRequest[] = [];
      const model: TextModel = {
        async complete(request) {
          requests.push(request);
          await later();
          return request.system.includes('write for the game master')
            ? { ok: false, error: 'timeout' }
            : ok('Bien.');
        },
      };
      expect(
        await summariseSession({ model }, { group: longest.group, gm: longest.gm }),
      ).toStrictEqual({ ok: false, error: 'timeout' });
      expect(requests.length).toBeLessThan(14);
    });
  });

  test('the scripted model of the tests fits the port', async () => {
    const model = createScriptedTextModel(['Uno.', 'Dos.']);
    const outcome = await summariseSession({ model }, { group: [GROUP_LINE], gm: [GROUP_LINE] });
    expect(outcome.ok).toBe(true);
  });
});
