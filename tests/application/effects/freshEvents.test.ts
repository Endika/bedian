import { describe, expect, test } from 'vitest';
import {
  createListingWatch,
  FRESH_KEPT,
  keepNewest,
} from '../../../src/application/effects/freshEvents';
import { NEWER_LIMIT } from '../../../src/application/gamelog/GameEvent';
import { said } from './lines';

describe('the events that are kept', () => {
  const seqs = (events: readonly { seq: number }[]) => events.map(({ seq }) => seq);

  test('are in order of number and have no repeats', () => {
    const held = [said({ seq: 1 }), said({ seq: 3 })];
    expect(seqs(keepNewest(held, [said({ seq: 2 }), said({ seq: 3 })]))).toEqual([1, 2, 3]);
  });

  test('are 400 at most, and the newest', () => {
    expect(FRESH_KEPT).toBe(400);
    const all = Array.from({ length: 401 }, (_, index) => said({ seq: index + 1 }));
    const kept = keepNewest(all.slice(0, 200), all.slice(200));
    expect(kept).toHaveLength(400);
    expect(kept[0]?.seq).toBe(2);
    expect(kept.at(-1)?.seq).toBe(401);
    expect(keepNewest([], all.slice(0, 400))).toHaveLength(400);
  });
});

describe('which events are lived', () => {
  const listen = () => {
    const watch = createListingWatch();
    watch.link('live');
    return watch;
  };
  const read = (watch: ReturnType<typeof createListingWatch>, hidden = false, count = 1) =>
    watch.end(watch.begin(hidden), hidden, count);

  test('are those of a listing asked while the person looks, and answered while they look', () => {
    const watch = listen();
    expect(read(watch)).toBe(true);
    expect(read(watch)).toBe(true);
  });

  test('are those of a screen that has no live connection but has never had one, which asks every few seconds', () => {
    const watch = createListingWatch();
    watch.link('down');
    expect(read(watch)).toBe(true);
    expect(read(watch)).toBe(true);
  });

  describe('a page that was hidden', () => {
    test('has lived nothing in the listing of its return, and lives what comes after', () => {
      const watch = listen();
      watch.hide();
      expect(read(watch)).toBe(false);
      expect(read(watch)).toBe(true);
    });

    test('lives nothing of a listing that is answered while it is hidden', () => {
      const watch = listen();
      expect(watch.end(watch.begin(false), true, 1)).toBe(false);
    });

    test('lives nothing of a listing that was asked while it was hidden', () => {
      const watch = listen();
      expect(read(watch, true)).toBe(false);
    });

    test('lives nothing of a listing that was in the air when it was hidden', () => {
      const watch = listen();
      const listing = watch.begin(false);
      watch.hide();
      expect(watch.end(listing, false, 1)).toBe(false);
      expect(read(watch)).toBe(false);
      expect(read(watch)).toBe(true);
    });

    test('stays unsettled while the listings asked hidden go by', () => {
      const watch = listen();
      watch.hide();
      expect(read(watch, true)).toBe(false);
      expect(read(watch, true)).toBe(false);
      expect(read(watch)).toBe(false);
      expect(read(watch)).toBe(true);
    });

    test('is still to settle when the listing of its return failed', () => {
      const watch = listen();
      watch.hide();
      watch.fail(watch.begin(false));
      expect(read(watch)).toBe(false);
      expect(read(watch)).toBe(true);
    });

    test('is still to settle when it was hidden while the listing that failed was asked', () => {
      const watch = listen();
      const listing = watch.begin(false);
      watch.hide();
      watch.fail(listing);
      expect(read(watch)).toBe(false);
      expect(read(watch)).toBe(true);
    });

    test('a failed listing of a page that was not hidden settles nothing', () => {
      const watch = listen();
      watch.fail(watch.begin(false));
      expect(read(watch)).toBe(true);
    });
  });

  describe('a connection that was lost', () => {
    test('lives nothing while it is down, though the screen asks every few seconds', () => {
      const watch = listen();
      watch.link('down');
      expect(read(watch)).toBe(false);
      expect(read(watch)).toBe(false);
    });

    test('lives nothing of the listing that reads what the loss made it miss, nor of one that began before it came back', () => {
      const watch = listen();
      watch.link('down');
      const reading = watch.begin(false);
      watch.link('live');
      expect(watch.end(reading, false, 1)).toBe(false);
    });

    test('lives again what comes after it is back', () => {
      const watch = listen();
      watch.link('down');
      watch.link('live');
      expect(read(watch)).toBe(true);
    });

    test('lives nothing of a listing in the air when it went down', () => {
      const watch = listen();
      const listing = watch.begin(false);
      watch.link('down');
      expect(watch.end(listing, false, 1)).toBe(false);
    });

    test('goes down again after being back', () => {
      const watch = listen();
      watch.link('down');
      watch.link('live');
      watch.link('down');
      expect(read(watch)).toBe(false);
    });

    test('a second report that it is down changes nothing', () => {
      const watch = listen();
      watch.link('down');
      watch.link('down');
      watch.link('live');
      expect(read(watch)).toBe(true);
    });

    test('a second report that it is live changes nothing', () => {
      const watch = listen();
      watch.link('live');
      expect(read(watch)).toBe(true);
    });
  });

  describe('a page that is full', () => {
    test('is followed by the rest of it, which is not lived either', () => {
      expect(NEWER_LIMIT).toBe(200);
      const watch = listen();
      expect(read(watch, false, NEWER_LIMIT)).toBe(true);
      expect(read(watch, false, 3)).toBe(false);
      expect(read(watch, false, 3)).toBe(true);
    });

    test('is a page of 200 or more, and one of 199 is not', () => {
      const watch = listen();
      expect(read(watch, false, NEWER_LIMIT - 1)).toBe(true);
      expect(read(watch, false, 1)).toBe(true);
      expect(read(watch, false, NEWER_LIMIT + 1)).toBe(true);
      expect(read(watch, false, 1)).toBe(false);
    });
  });
});
