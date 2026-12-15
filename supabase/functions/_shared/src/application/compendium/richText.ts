// Generated from src/application/compendium/richText.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type TextBlock =
  | { readonly kind: 'paragraph'; readonly text: string }
  | { readonly kind: 'caption'; readonly text: string }
  | { readonly kind: 'list'; readonly items: readonly string[] };

const BULLET = '• ';

function isCaption(line: string): boolean {
  return line.startsWith('(') && line.endsWith(')');
}

/** Turns the text of an entry, one paragraph or list line per line, into blocks to render. */
export function parseText(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const last = blocks.at(-1);
    if (line.startsWith(BULLET)) {
      const item = line.slice(BULLET.length);
      if (last?.kind === 'list')
        blocks[blocks.length - 1] = { kind: 'list', items: [...last.items, item] };
      else blocks.push({ kind: 'list', items: [item] });
    } else if (isCaption(line)) {
      blocks.push({ kind: 'caption', text: line.slice(1, -1) });
    } else {
      blocks.push({ kind: 'paragraph', text: line });
    }
  }
  return blocks;
}
