import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { useChatUnread } from '../../../src/ui/table/useChatUnread';

afterEach(cleanup);

type Props = { events: readonly { seq: number }[]; loaded: boolean; watching: boolean };

function Probe({ events, loaded, watching }: Props) {
  return <p>{`unread ${useChatUnread(events, loaded, watching)}`}</p>;
}

const at = (...seqs: number[]) => seqs.map((seq) => ({ seq }));

test('what is there on arrival is not new', () => {
  render(<Probe events={at(1, 2)} loaded watching={false} />);
  expect(screen.getByText('unread 0')).toBeTruthy();
});

test('counts what comes while the chat is not watched', () => {
  const view = render(<Probe events={at(1, 2)} loaded watching={false} />);
  view.rerender(<Probe events={at(1, 2, 3, 4)} loaded watching={false} />);
  expect(screen.getByText('unread 2')).toBeTruthy();
});

test('nothing is unread while the chat is watched, and it stays read on leaving it', () => {
  const view = render(<Probe events={at(1)} loaded watching />);
  view.rerender(<Probe events={at(1, 2)} loaded watching />);
  expect(screen.getByText('unread 0')).toBeTruthy();
  view.rerender(<Probe events={at(1, 2)} loaded watching={false} />);
  expect(screen.getByText('unread 0')).toBeTruthy();
  view.rerender(<Probe events={at(1, 2, 3)} loaded watching={false} />);
  expect(screen.getByText('unread 1')).toBeTruthy();
});

test('looking at the chat clears the count', () => {
  const view = render(<Probe events={at(1)} loaded watching={false} />);
  view.rerender(<Probe events={at(1, 2)} loaded watching={false} />);
  view.rerender(<Probe events={at(1, 2)} loaded watching />);
  expect(screen.getByText('unread 0')).toBeTruthy();
});

test('an empty record that has loaded counts from the start', () => {
  const view = render(<Probe events={[]} loaded watching={false} />);
  view.rerender(<Probe events={at(1)} loaded watching={false} />);
  expect(screen.getByText('unread 1')).toBeTruthy();
});

test('nothing is counted before the record has loaded', () => {
  const view = render(<Probe events={[]} loaded={false} watching={false} />);
  view.rerender(<Probe events={at(1)} loaded={false} watching={false} />);
  expect(screen.getByText('unread 0')).toBeTruthy();
});
