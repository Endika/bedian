import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, expect, test } from 'vitest';
import type { TableTab } from '../../../src/application/table/tabs';
import { TableTabs } from '../../../src/ui/table/TableTabs';

afterEach(cleanup);

function Harness({ unread = 0 }: { unread?: number }) {
  const [selected, setSelected] = useState<TableTab>('board');
  return (
    <TableTabs
      tabs={['board', 'chat', 'copilot']}
      selected={selected}
      onSelect={setSelected}
      unread={unread}
    />
  );
}

const selected = () => screen.getByRole('tab', { selected: true }).textContent;

test('is a tablist of tabs with the chosen one selected and the others out of the tab order', () => {
  render(<Harness />);
  expect(screen.getByRole('tablist').getAttribute('aria-label')).toBe('Partes de la mesa');
  expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
    'Tablero',
    'Chat',
    'Copiloto',
  ]);
  expect(selected()).toBe('Tablero');
  expect(screen.getByRole('tab', { name: 'Chat' }).getAttribute('tabindex')).toBe('-1');
  expect(screen.getByRole('tab', { name: 'Tablero' }).getAttribute('tabindex')).toBe('0');
  expect(screen.getByRole('tab', { name: 'Chat' }).getAttribute('aria-controls')).toBe(
    'table-panel-chat',
  );
  expect(screen.getByRole('tab', { name: 'Chat' }).id).toBe('table-tab-chat');
});

test('a click chooses the tab', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('tab', { name: 'Copiloto' }));
  expect(selected()).toBe('Copiloto');
});

test('the arrow keys choose the next tab and move the focus to it', () => {
  render(<Harness />);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Tablero' }), { key: 'ArrowRight' });
  expect(selected()).toBe('Chat');
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Chat' }));
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Chat' }), { key: 'End' });
  expect(selected()).toBe('Copiloto');
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Copiloto' }));
});

test('another key leaves the tab as it is', () => {
  render(<Harness />);
  const notPrevented = fireEvent.keyDown(screen.getByRole('tab', { name: 'Tablero' }), {
    key: 'a',
  });
  expect(notPrevented).toBe(true);
  expect(selected()).toBe('Tablero');
});

test('the unread lines are told on the chat tab, and only there', () => {
  render(<Harness unread={3} />);
  expect(screen.getByRole('tab', { name: 'Chat, 3 sin leer' })).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Copiloto' })).toBeTruthy();
});

test('no unread lines, no count', () => {
  render(<Harness />);
  expect(screen.getByRole('tab', { name: 'Chat' }).querySelector('.table-tab-badge')).toBeNull();
});
