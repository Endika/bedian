import { describe, expect, it } from 'vitest';
import {
  advance,
  BASE_MS,
  type Book,
  bubbleMs,
  bubblePlace,
  bubbleSize,
  bubbleText,
  clearOfEachOther,
  EMPTY_BOOK,
  hear,
  know,
  MAX_BUBBLE_CHARS,
  MAX_MS,
  MS_PER_CHAR,
  type Utterance,
  untilNext,
  type Voice,
  visibleBubbles,
} from '../../../../src/application/board/table/speechBubbles';

const tokens: Voice[] = [
  { id: 'orc', side: 'foe', ownerId: null },
  { id: 'elia', side: 'party', ownerId: 'u1' },
  { id: 'pet', side: 'neutral', ownerId: 'u1' },
];

const said = (key: string, token: string, text = 'Hola'): Utterance => ({
  key,
  speaker: { token },
  text,
});

describe('bubbleText', () => {
  it('keeps a short text as it is', () => {
    expect(bubbleText('Hola, viajero')).toBe('Hola, viajero');
  });

  it('puts the text in one line without blanks at the ends', () => {
    expect(bubbleText('  Hola\n\n  viajero \t')).toBe('Hola viajero');
  });

  it('keeps a text of exactly the most letters', () => {
    const text = 'a'.repeat(MAX_BUBBLE_CHARS);
    expect(bubbleText(text)).toBe(text);
  });

  it('cuts a longer text with an ellipsis, to the most letters', () => {
    const cut = bubbleText('a'.repeat(MAX_BUBBLE_CHARS + 1));
    expect(cut).toBe(`${'a'.repeat(MAX_BUBBLE_CHARS - 1)}…`);
  });

  it('leaves no blank before the ellipsis', () => {
    const text = `${'a'.repeat(MAX_BUBBLE_CHARS - 2)} bbbbbb`;
    expect(bubbleText(text)).toBe(`${'a'.repeat(MAX_BUBBLE_CHARS - 2)}…`);
  });

  it('does not cut a letter made of two code units in half', () => {
    const text = '😀'.repeat(MAX_BUBBLE_CHARS + 5);
    expect(bubbleText(text)).toBe(`${'😀'.repeat(MAX_BUBBLE_CHARS - 1)}…`);
  });
});

describe('bubbleMs', () => {
  it('grows with the text', () => {
    expect(bubbleMs('')).toBe(BASE_MS);
    expect(bubbleMs('abcde')).toBe(BASE_MS + 5 * MS_PER_CHAR);
  });

  it('counts a letter of two code units once', () => {
    expect(bubbleMs('😀')).toBe(BASE_MS + MS_PER_CHAR);
  });

  it('stops growing at the cap', () => {
    const edge = (MAX_MS - BASE_MS) / MS_PER_CHAR;
    expect(bubbleMs('a'.repeat(edge))).toBe(MAX_MS);
    expect(bubbleMs('a'.repeat(edge + 1))).toBe(MAX_MS);
    expect(bubbleMs('a'.repeat(edge - 1))).toBe(MAX_MS - MS_PER_CHAR);
  });

  it('is about six seconds for a sentence', () => {
    expect(bubbleMs('a'.repeat(50))).toBe(6000);
  });
});

describe('know', () => {
  it('marks lines as read without showing them', () => {
    const book = know(EMPTY_BOOK, [said('a', 'orc')]);
    expect([...book.seen]).toEqual(['a']);
    expect(book.showing).toEqual([]);
    expect(book.waiting).toEqual([]);
  });

  it('keeps what was read before', () => {
    const book = know(know(EMPTY_BOOK, [said('a', 'orc')]), [said('b', 'orc')]);
    expect([...book.seen]).toEqual(['a', 'b']);
  });

  it('keeps what is on screen', () => {
    const shown = hear(EMPTY_BOOK, [said('a', 'orc')], tokens, 0);
    expect(know(shown, [said('b', 'orc')]).showing).toEqual(shown.showing);
  });
});

describe('hear', () => {
  it('shows a new line over the token that says it', () => {
    const book = hear(EMPTY_BOOK, [said('a', 'orc', 'Grr')], tokens, 100);
    expect(book.showing).toEqual([
      { key: 'a', tokenId: 'orc', text: 'Grr', until: 100 + BASE_MS + 3 * MS_PER_CHAR },
    ]);
  });

  it('cuts the text of the bubble and times the cut text', () => {
    const long = 'a'.repeat(500);
    const [bubble] = hear(EMPTY_BOOK, [said('a', 'orc', long)], tokens, 0).showing;
    expect(bubble?.text).toBe(bubbleText(long));
    expect(bubble?.until).toBe(MAX_MS);
  });

  it('shows the line of a person over the party token they move', () => {
    const book = hear(
      EMPTY_BOOK,
      [{ key: 'm', speaker: { person: 'u1' }, text: 'Hola' }],
      tokens,
      0,
    );
    expect(book.showing.map(({ tokenId }) => tokenId)).toEqual(['elia']);
  });

  it('does not use a token of another side for a person', () => {
    const only: Voice[] = [{ id: 'pet', side: 'neutral', ownerId: 'u1' }];
    const book = hear(EMPTY_BOOK, [{ key: 'm', speaker: { person: 'u1' }, text: 'Hola' }], only, 0);
    expect(book.showing).toEqual([]);
  });

  it('does not use the token of another person', () => {
    const book = hear(
      EMPTY_BOOK,
      [{ key: 'm', speaker: { person: 'u2' }, text: 'Hola' }],
      tokens,
      0,
    );
    expect(book.showing).toEqual([]);
  });

  it('shows nothing for a token the viewer does not see, now or later', () => {
    const heard = hear(EMPTY_BOOK, [said('a', 'ghost')], tokens, 0);
    expect(heard.showing).toEqual([]);
    expect(heard.waiting).toEqual([]);
    const later = hear(
      heard,
      [said('a', 'ghost')],
      [...tokens, { id: 'ghost', side: 'foe', ownerId: null }],
      1,
    );
    expect(later.showing).toEqual([]);
  });

  it('does not show again a line it has read', () => {
    const first = hear(EMPTY_BOOK, [said('a', 'orc')], tokens, 0);
    const expired = advance(first, 1e6);
    expect(hear(expired, [said('a', 'orc')], tokens, 1e6).showing).toEqual([]);
  });

  it('does not show a line known when the board opened', () => {
    const opened = know(EMPTY_BOOK, [said('old', 'orc')]);
    expect(
      hear(opened, [said('old', 'orc'), said('new', 'orc')], tokens, 0).showing.map((b) => b.key),
    ).toEqual(['new']);
  });

  it('reads a line repeated in the same batch once', () => {
    const book = hear(EMPTY_BOOK, [said('a', 'orc'), said('a', 'orc')], tokens, 0);
    expect(book.showing).toHaveLength(1);
    expect(book.waiting).toEqual([]);
  });

  it('queues the lines of one speaker one after another', () => {
    const first = hear(EMPTY_BOOK, [said('a', 'orc', 'Uno'), said('b', 'orc', 'Dos')], tokens, 0);
    expect(first.showing.map((b) => b.key)).toEqual(['a']);
    expect(first.waiting.map((l) => l.key)).toEqual(['b']);
    const until = first.showing[0]?.until as number;
    expect(advance(first, until - 1).showing.map((b) => b.key)).toEqual(['a']);
    const second = advance(first, until);
    expect(second.showing.map((b) => b.key)).toEqual(['b']);
    expect(second.showing[0]?.until).toBe(until + BASE_MS + 3 * MS_PER_CHAR);
    expect(second.waiting).toEqual([]);
  });

  it('lets different speakers talk at the same time', () => {
    const book = hear(EMPTY_BOOK, [said('a', 'orc'), said('b', 'elia')], tokens, 0);
    expect(book.showing.map((b) => b.tokenId)).toEqual(['orc', 'elia']);
  });

  it('queues a line that comes while its speaker is talking', () => {
    const first = hear(EMPTY_BOOK, [said('a', 'orc')], tokens, 0);
    const second = hear(first, [said('b', 'orc')], tokens, 10);
    expect(second.showing.map((b) => b.key)).toEqual(['a']);
    expect(second.waiting.map((l) => l.key)).toEqual(['b']);
  });

  it('keeps the order of the queue of each speaker', () => {
    const book = hear(
      EMPTY_BOOK,
      [said('a', 'orc'), said('b', 'orc'), said('c', 'orc')],
      tokens,
      0,
    );
    expect(book.waiting.map((l) => l.key)).toEqual(['b', 'c']);
  });
});

describe('advance', () => {
  it('drops a bubble when its time is up, not before', () => {
    const book = hear(EMPTY_BOOK, [said('a', 'orc', 'x')], tokens, 0);
    const until = book.showing[0]?.until as number;
    expect(advance(book, until - 1).showing).toHaveLength(1);
    expect(advance(book, until).showing).toEqual([]);
  });

  it('is the same book when nothing is due', () => {
    const book: Book = EMPTY_BOOK;
    expect(advance(book, 5)).toEqual(book);
  });
});

describe('visibleBubbles', () => {
  it('leaves out the bubbles of tokens the viewer does not see', () => {
    const book = hear(EMPTY_BOOK, [said('a', 'orc'), said('b', 'elia')], tokens, 0);
    const elia = { id: 'elia', x: 1 };
    expect(visibleBubbles(book, [elia]).map(({ bubble }) => bubble.key)).toEqual(['b']);
    expect(visibleBubbles(book, [elia])[0]?.token).toBe(elia);
    expect(visibleBubbles(book, [])).toEqual([]);
  });
});

describe('untilNext', () => {
  it('has no time when nothing is showing', () => {
    expect(untilNext(EMPTY_BOOK, 0)).toBeNull();
  });

  it('is the time left to the first bubble to go', () => {
    const book = hear(
      EMPTY_BOOK,
      [said('a', 'orc', 'x'), said('b', 'elia', 'xxxxxxxxxx')],
      tokens,
      0,
    );
    expect(untilNext(book, 100)).toBe(BASE_MS + MS_PER_CHAR - 100);
  });

  it('is zero for a bubble already due', () => {
    const book = hear(EMPTY_BOOK, [said('a', 'orc', 'x')], tokens, 0);
    expect(untilNext(book, 1e6)).toBe(0);
  });
});

describe('bubbleSize', () => {
  it('is never narrower than the minimum', () => {
    expect(bubbleSize('Hi').width).toBe(96);
  });

  it('grows with the text up to the maximum', () => {
    expect(bubbleSize('a'.repeat(20)).width).toBe(20 * 7 + 24);
    expect(bubbleSize('a'.repeat(30)).width).toBe(234);
    expect(bubbleSize('a'.repeat(31)).width).toBe(240);
    expect(bubbleSize('a'.repeat(100)).width).toBe(240);
  });

  it('gets taller with each line', () => {
    expect(bubbleSize('Hi').height).toBe(18 + 24);
    expect(bubbleSize('a'.repeat(100)).height).toBe(Math.ceil(700 / 216) * 18 + 24);
  });

  it('counts a letter of two code units once', () => {
    expect(bubbleSize('😀😀😀😀').width).toBe(96);
    expect(bubbleSize('😀'.repeat(20)).width).toBe(164);
  });
});

describe('bubblePlace', () => {
  const screen = { width: 800, height: 600 };
  const size = { width: 100, height: 40 };

  it('goes centred above the token', () => {
    const at = bubblePlace({ x: 300, y: 300, width: 40, height: 40 }, size, screen);
    expect(at).toEqual({ x: 270, y: 254, below: false, tail: 50 });
  });

  it('goes below when there is no room above', () => {
    const at = bubblePlace({ x: 300, y: 10, width: 40, height: 40 }, size, screen);
    expect(at.below).toBe(true);
    expect(at.y).toBe(56);
  });

  it('does not say it is below when a screen too small for both leaves it over the token', () => {
    const at = bubblePlace({ x: 300, y: 44, width: 40, height: 20 }, size, {
      width: 800,
      height: 90,
    });
    expect(at.y).toBe(44);
    expect(at.below).toBe(false);
  });

  it('stays inside the screen with the tail on the token', () => {
    const left = bubblePlace({ x: 10, y: 300, width: 40, height: 40 }, size, screen);
    expect(left.x).toBe(6);
    expect(left.tail).toBe(24);
    const right = bubblePlace({ x: 740, y: 300, width: 40, height: 40 }, size, screen);
    expect(right.x).toBe(694);
    expect(right.tail).toBe(66);
  });

  it('keeps the tail off the corners of the bubble', () => {
    const far = bubblePlace({ x: -200, y: 300, width: 40, height: 40 }, size, screen);
    expect(far.tail).toBe(14);
    const beyond = bubblePlace({ x: 2000, y: 300, width: 40, height: 40 }, size, screen);
    expect(beyond.tail).toBe(86);
  });
});

describe('clearOfEachOther', () => {
  const at = (x: number, y: number, below = false) => ({ x, y, width: 100, height: 40, below });

  it('leaves bubbles that do not touch where they are', () => {
    expect(clearOfEachOther([at(0, 100), at(100, 100), at(0, 140), at(500, 500)])).toEqual([
      100, 100, 140, 500,
    ]);
  });

  it('puts a bubble above its token over the one it covers', () => {
    expect(clearOfEachOther([at(0, 100), at(50, 100)])).toEqual([100, 54]);
  });

  it('puts a bubble below its token under the one it covers', () => {
    expect(clearOfEachOther([at(0, 100, true), at(50, 100, true)])).toEqual([100, 146]);
  });

  it('moves clear of each of the bubbles before it', () => {
    expect(clearOfEachOther([at(0, 100), at(50, 100), at(25, 100)])).toEqual([100, 54, 8]);
  });

  it('does not count bubbles that only touch at an edge', () => {
    expect(clearOfEachOther([at(0, 100), at(100, 100), at(0, 140)])).toEqual([100, 100, 140]);
  });

  it.each([
    ['one to the right of the earlier one', at(0, 100), at(200, 100)],
    ['one to the left of the earlier one', at(200, 100), at(0, 100)],
    ['one below the earlier one', at(0, 100), at(0, 300)],
    ['one above the earlier one', at(0, 300), at(0, 100)],
    ['one touching the earlier one on its right', at(0, 100), at(100, 100)],
    ['one touching the earlier one on its left', at(100, 100), at(0, 100)],
    ['one touching the earlier one below', at(0, 100), at(0, 140)],
    ['one touching the earlier one above', at(0, 140), at(0, 100)],
  ])('leaves %s where it is', (_, first, second) => {
    expect(clearOfEachOther([first, second])).toEqual([first.y, second.y]);
  });

  it('keeps the first bubble where it is', () => {
    expect(clearOfEachOther([at(0, 100)])).toEqual([100]);
    expect(clearOfEachOther([])).toEqual([]);
  });
});
