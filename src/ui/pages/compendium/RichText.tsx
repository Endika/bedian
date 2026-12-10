import { Fragment } from 'preact';
import { pathFor } from '../../../application/compendium/categories';
import { parseText, type TextBlock } from '../../../application/compendium/richText';
import type { Segment } from '../../../application/compendium/spellLinks';
import { withBase } from '../../../application/navigation/paths';

export type Linker = (line: string) => Segment[];

function Line({ text, linker }: { text: string; linker?: Linker | undefined }) {
  if (!linker) return <>{text}</>;
  return (
    <>
      {linker(text).map((segment, index) => (
        <Fragment key={index}>
          {segment.spellId ? (
            <a href={withBase(pathFor('spells', segment.spellId))}>{segment.text}</a>
          ) : (
            segment.text
          )}
        </Fragment>
      ))}
    </>
  );
}

function Block({ block, linker }: { block: TextBlock; linker?: Linker | undefined }) {
  if (block.kind === 'list')
    return (
      <ul>
        {block.items.map((item) => (
          <li key={item}>
            <Line text={item} linker={linker} />
          </li>
        ))}
      </ul>
    );
  if (block.kind === 'caption') return <p class="text-caption">{block.text}</p>;
  return (
    <p>
      <Line text={block.text} linker={linker} />
    </p>
  );
}

export function RichText({ text, linker }: { text: string; linker?: Linker | undefined }) {
  return (
    <div class="rich-text">
      {parseText(text).map((block, index) => (
        <Block key={index} block={block} linker={linker} />
      ))}
    </div>
  );
}

/** A named entry such as a trait or an action: its name leads the first paragraph. */
export function NamedText({
  name,
  text,
  linker,
}: {
  name: string;
  text: string;
  linker?: Linker | undefined;
}) {
  const newline = text.indexOf('\n');
  const first = newline < 0 ? text : text.slice(0, newline);
  const rest = newline < 0 ? '' : text.slice(newline + 1);
  return (
    <div class="rich-text named-text">
      <p>
        <strong class="named-text-name">{name}.</strong> <Line text={first} linker={linker} />
      </p>
      {rest === '' ? null : <RichText text={rest} linker={linker} />}
    </div>
  );
}
