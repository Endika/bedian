import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  checkBundleSize,
  findInitialScripts,
  findThreeLeaks,
  main,
  measureDiceChunk,
  measureIcons,
  measureInitialScripts,
} from '../../scripts/check-bundle-size.mjs';

const LIMIT = 250 * 1024;

test('fails when initial JS exceeds the limit', () => {
  const files = [
    { name: 'a.js', gzipBytes: 200000 },
    { name: 'b.js', gzipBytes: 60000 },
  ];
  expect(checkBundleSize(files, LIMIT)).toEqual({ ok: false, totalBytes: 260000 });
});

test('passes when initial JS is within the limit', () => {
  expect(checkBundleSize([{ name: 'a.js', gzipBytes: 100000 }], LIMIT)).toEqual({
    ok: true,
    totalBytes: 100000,
  });
});

test('passes when the total equals the limit exactly', () => {
  expect(checkBundleSize([{ name: 'a.js', gzipBytes: LIMIT }], LIMIT).ok).toBe(true);
});

test('finds scripts and modulepreloads in the built html', () => {
  const html = `<head>
    <script type="module" crossorigin src="/bedian/assets/index-1.js"></script>
    <link rel="modulepreload" crossorigin href="/bedian/assets/vendor-2.js">
    <link rel="stylesheet" href="/bedian/assets/index-3.css">
  </head>`;
  expect(findInitialScripts(html)).toEqual([
    '/bedian/assets/index-1.js',
    '/bedian/assets/vendor-2.js',
  ]);
});

test('ignores <scripts> tags and data-src attributes', () => {
  const html = '<scripts src="/x.js"></scripts><script data-src="/y.js"></script>';
  expect(findInitialScripts(html)).toEqual([]);
});

test('matches a modulepreload link with rel before href or after crossorigin', () => {
  const html = '<link crossorigin rel="modulepreload" href="/bedian/a.js">';
  expect(findInitialScripts(html)).toEqual(['/bedian/a.js']);
});

test('ignores links that are not modulepreload', () => {
  expect(findInitialScripts('<link rel="preload" href="/bedian/a.js">')).toEqual([]);
});

test('returns a url once when it is both script and preload', () => {
  const html =
    '<script type="module" src="/bedian/a.js"></script><link rel="modulepreload" href="/bedian/a.js">';
  expect(findInitialScripts(html)).toEqual(['/bedian/a.js']);
});

test('returns nothing for html without scripts', () => {
  expect(findInitialScripts('<html></html>')).toEqual([]);
});

let dist: string;

function writeDist(html: string, assets: Record<string, string>) {
  writeFileSync(path.join(dist, 'index.html'), html);
  mkdirSync(path.join(dist, 'assets'));
  for (const [name, content] of Object.entries(assets)) {
    writeFileSync(path.join(dist, 'assets', name), content);
  }
}

function noise(bytes: number) {
  let state = 1;
  let out = '';
  for (let i = 0; i < bytes; i++) {
    state = (state * 1103515245 + 12345) % 2147483648;
    out += String.fromCharCode(33 + (state % 90));
  }
  return out;
}

beforeEach(() => {
  dist = mkdtempSync(path.join(tmpdir(), 'bedian-dist-'));
});

afterEach(() => {
  rmSync(dist, { recursive: true, force: true });
  vi.restoreAllMocks();
});

test('resolves urls with and without the base and gzips each file', () => {
  const body = 'console.log(1);'.repeat(50);
  writeDist(
    '<script type="module" src="/bedian/assets/a.js"></script><script src="/assets/b.js"></script>',
    { 'a.js': body, 'b.js': body },
  );
  const gz = gzipSync(body).length;
  expect(measureInitialScripts(dist, '/bedian/')).toEqual([
    { name: 'assets/a.js', gzipBytes: gz },
    { name: 'assets/b.js', gzipBytes: gz },
  ]);
});

test('main exits 1 and reports the measured size when over the limit', () => {
  const body = noise(5000);
  writeDist('<script type="module" src="/bedian/assets/a.js"></script>', {
    'a.js': body,
    'createThreeDie-abc123.js': 'x',
  });
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const gz = gzipSync(body).length;
  const out = main(dist, 1024);
  expect(out.result).toEqual({ ok: false, totalBytes: gz });
  expect(out.exitCode).toBe(1);
  expect(log).toHaveBeenCalledWith(`Initial JS: ${(gz / 1024).toFixed(1)} KB gzip (limit 1 KB)`);
});

test('main exits 0 when both the initial JS and the dice chunk are under their limits', () => {
  writeDist('<script type="module" src="/bedian/assets/a.js"></script>', {
    'a.js': 'x',
    'createThreeDie-abc123.js': 'y',
  });
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const out = main(dist);
  expect(out.exitCode).toBe(0);
  expect(out.result.ok).toBe(true);
  expect(out.dice).toEqual({
    name: 'assets/createThreeDie-abc123.js',
    gzipBytes: gzipSync('y').length,
    ok: true,
  });
  expect(log).toHaveBeenCalledWith(
    `Dice chunk: ${(gzipSync('y').length / 1024).toFixed(1)} KB gzip (limit 160 KB)`,
  );
});

test('main exits 1 when the dice chunk is over its own limit', () => {
  const body = noise(5000);
  writeDist('<script type="module" src="/bedian/assets/a.js"></script>', {
    'a.js': 'x',
    'createThreeDie-abc123.js': body,
  });
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const gz = gzipSync(body).length;
  const out = main(dist, LIMIT, 1024);
  expect(out.result.ok).toBe(true);
  expect(out.dice?.ok).toBe(false);
  expect(out.exitCode).toBe(1);
  expect(log).toHaveBeenCalledWith(`Dice chunk: ${(gz / 1024).toFixed(1)} KB gzip (limit 1 KB)`);
});

test('main passes when the dice chunk is exactly at its limit', () => {
  const body = noise(5000);
  writeDist('<script type="module" src="/bedian/assets/a.js"></script>', {
    'a.js': 'x',
    'createThreeDie-abc123.js': body,
  });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  expect(main(dist, LIMIT, gzipSync(body).length).exitCode).toBe(0);
});

test('main exits 1 when the build has no dice chunk to measure', () => {
  writeDist('<script type="module" src="/bedian/assets/a.js"></script>', { 'a.js': 'x' });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const out = main(dist);
  expect(out.exitCode).toBe(1);
  expect(out.dice).toBeNull();
  expect(err).toHaveBeenCalledWith(
    'No dice chunk found in assets: refusing to skip the lazy 3D budget',
  );
});

describe('findThreeLeaks', () => {
  test('lists the chunks, other than the dice one, that carry Three.js', () => {
    writeDist('', {
      'createThreeDie-a.js': 'window.__THREE__=1',
      'index-b.js': 'x;window.__THREE__=1',
      'Table-c.js': 'nothing',
      'style.css': '__THREE__',
    });
    expect(findThreeLeaks(dist)).toEqual(['assets/index-b.js']);
  });

  test('is empty when only the dice chunk has it, or there are no assets', () => {
    writeDist('', { 'createThreeDie-a.js': '__THREE__', 'index-b.js': 'x' });
    expect(findThreeLeaks(dist)).toEqual([]);
    rmSync(path.join(dist, 'assets'), { recursive: true });
    expect(findThreeLeaks(dist)).toEqual([]);
  });

  test('makes main fail and name every chunk', () => {
    writeDist('<script type="module" src="/bedian/assets/a.js"></script>', {
      'a.js': 'window.__THREE__=1',
      'b.js': 'self.__THREE__=1',
      'createThreeDie-abc123.js': 'y',
    });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = main(dist);
    expect(out.exitCode).toBe(1);
    expect(out.dice?.ok).toBe(false);
    expect(err).toHaveBeenCalledWith(
      expect.stringMatching(
        /^Three\.js leaked outside the dice chunk: assets\/[ab]\.js, assets\/[ab]\.js$/,
      ),
    );
  });
});

describe('measureDiceChunk', () => {
  test('does not take a name with nothing between the dash and the extension', () => {
    writeDist('', { 'createThreeDie-.js': 'a' });
    expect(measureDiceChunk(dist)).toBeNull();
  });

  test('finds the chunk by name and gzips it', () => {
    writeDist('', { 'createThreeDie-Dh3k_x.js': noise(300), 'other-abc.js': 'z' });
    expect(measureDiceChunk(dist)).toEqual({
      name: 'assets/createThreeDie-Dh3k_x.js',
      gzipBytes: gzipSync(noise(300)).length,
    });
  });

  test('is null without an assets folder', () => {
    expect(measureDiceChunk(dist)).toBeNull();
  });

  test('is null when no chunk matches, or when more than one does', () => {
    writeDist('', {
      'createThreeDie.js': 'a',
      'xcreateThreeDie-abc.js': 'a',
      'createThreeDie-abc.css': 'a',
    });
    expect(measureDiceChunk(dist)).toBeNull();
    writeFileSync(path.join(dist, 'assets', 'createThreeDie-1.js'), 'a');
    writeFileSync(path.join(dist, 'assets', 'createThreeDie-2.js'), 'a');
    expect(measureDiceChunk(dist)).toBeNull();
  });
});

test('main exits 1 when no initial script is found', () => {
  writeFileSync(path.join(dist, 'index.html'), '<html></html>');
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const out = main(dist);
  expect(out.exitCode).toBe(1);
  expect(out.result).toEqual({ ok: false, totalBytes: 0 });
  expect(err).toHaveBeenCalledWith(
    'No initial JS found in index.html: refusing to report a 0 KB bundle',
  );
});

test('strips only the leading slash from urls outside the base', () => {
  mkdirSync(path.join(dist, 'other', 'assets'), { recursive: true });
  writeFileSync(path.join(dist, 'other', 'assets', 'a.js'), 'x');
  writeFileSync(path.join(dist, 'index.html'), '<script src="/other/assets/a.js"></script>');
  expect(measureInitialScripts(dist, '/bedian/').map((file) => file.name)).toEqual([
    'other/assets/a.js',
  ]);
});

test('keeps relative urls outside the base untouched', () => {
  mkdirSync(path.join(dist, 'assets', 'nested'), { recursive: true });
  writeFileSync(path.join(dist, 'assets', 'nested', 'b.js'), 'x');
  writeFileSync(path.join(dist, 'index.html'), '<script src="assets/nested/b.js"></script>');
  expect(measureInitialScripts(dist, '/bedian/').map((file) => file.name)).toEqual([
    'assets/nested/b.js',
  ]);
});

describe('the icons budget', () => {
  let icons: string;

  beforeEach(() => {
    icons = mkdtempSync(path.join(tmpdir(), 'bedian-icons-'));
  });

  afterEach(() => {
    rmSync(icons, { recursive: true, force: true });
  });

  test('measureIcons adds up the gzip size of the svg files and ignores anything else', () => {
    const a = noise(3000);
    const b = noise(2000);
    writeFileSync(path.join(icons, 'a.svg'), a);
    writeFileSync(path.join(icons, 'b.svg'), b);
    writeFileSync(path.join(icons, 'notes.txt'), noise(4000));
    writeFileSync(path.join(icons, 'c.svg.bak'), noise(4000));
    expect(measureIcons(icons)).toEqual({
      count: 2,
      gzipBytes: gzipSync(a).length + gzipSync(b).length,
    });
  });

  test('measureIcons of an empty folder is zero', () => {
    expect(measureIcons(icons)).toEqual({ count: 0, gzipBytes: 0 });
  });

  function buildWithIcons(limitBytes: number, body: string) {
    writeDist('<script type="module" src="/bedian/assets/a.js"></script>', {
      'a.js': 'x',
      'createThreeDie-abc123.js': 'y',
    });
    writeFileSync(path.join(icons, 'a.svg'), body);
    return main(dist, LIMIT, 160 * 1024, { dir: icons, limitBytes });
  }

  test('main reports the icons and passes when they are within the budget', () => {
    const body = noise(3000);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const gz = gzipSync(body).length;
    const out = buildWithIcons(gz, body);
    expect(out.icons).toEqual({ count: 1, gzipBytes: gz, ok: true });
    expect(out.exitCode).toBe(0);
    expect(log).toHaveBeenCalledWith(
      `Icons: 1 files, ${(gz / 1024).toFixed(1)} KB gzip (limit ${(gz / 1024).toString()} KB)`,
    );
  });

  test('main exits 1 when the icons weigh more than their budget', () => {
    const body = noise(3000);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const out = buildWithIcons(gzipSync(body).length - 1, body);
    expect(out.icons?.ok).toBe(false);
    expect(out.result.ok).toBe(true);
    expect(out.dice?.ok).toBe(true);
    expect(out.exitCode).toBe(1);
  });

  test('main skips the icons when none are given', () => {
    writeDist('<script type="module" src="/bedian/assets/a.js"></script>', {
      'a.js': 'x',
      'createThreeDie-abc123.js': 'y',
    });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const out = main(dist);
    expect(out.icons).toBeNull();
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining('Icons:'));
  });
});
