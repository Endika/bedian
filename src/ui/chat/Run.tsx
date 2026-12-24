import type { ComponentChildren } from 'preact';
import type { TimelineEntry } from '../../application/gamelog/timeline';
import type { Speakers } from '../../application/table/speakers';

type Props = {
  entries: readonly TimelineEntry[];
  speakers: Speakers;
  /** The whole line of an entry, numbers and all. */
  line(entry: TimelineEntry): ComponentChildren;
};

/** What happened in a row in a fight, in one line that opens to show the dice. */
export function Run({ entries, speakers, line }: Props) {
  const results = entries.filter(({ line }) => line.kind === 'combat' && line.gist);
  if (results.length === 0) return <>{entries.map(line)}</>;
  return (
    <li class="chat-run">
      <details>
        <summary>
          {results.map(({ key, line }, index) => (
            <span key={key}>
              {index === 0 ? '' : ' · '}
              <strong class="chat-name" data-tint={speakers.ofAuthor(line.by).tint}>
                {line.who}
              </strong>{' '}
              {line.kind === 'combat' ? line.gist : null}
            </span>
          ))}
        </summary>
        <ol class="chat-list">{entries.map(line)}</ol>
      </details>
    </li>
  );
}
