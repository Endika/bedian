import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import { SearchCombobox } from '../../../src/ui/search/SearchCombobox';

afterEach(cleanup);

type Item = { id: string; name: string; detail?: string; icon?: string };
const items: Item[] = [
  { id: 'a', name: 'Goblin', detail: 'VD 1/4', icon: '/g.svg' },
  { id: 'b', name: 'Gnoll', detail: 'VD 1/2' },
  { id: 'c', name: 'Orco' },
];

function setup(
  over: { items?: Item[]; selectedKey?: string | null; limit?: number; disabled?: boolean } = {},
) {
  const onPick = vi.fn();
  render(
    <SearchCombobox
      label="Buscar"
      items={over.items ?? items}
      keyOf={(item) => item.id}
      textOf={(item) => item.name}
      describe={(item) => ({ icon: item.icon, detail: item.detail })}
      selectedKey={over.selectedKey}
      limit={over.limit}
      disabled={over.disabled}
      onPick={onPick}
    />,
  );
  const box = screen.getByRole('combobox', { name: 'Buscar' }) as HTMLInputElement;
  const list = () => screen.queryByRole('listbox');
  return { box, onPick, list };
}

const names = () => screen.queryAllByRole('option').map((option) => option.textContent);

test('starts closed and opens on focus with every item', () => {
  const { box, list } = setup();
  expect(box.getAttribute('aria-expanded')).toBe('false');
  expect(box.getAttribute('aria-controls')).toBe(screen.getByRole('listbox', { hidden: true }).id);
  expect(list()).toBeNull();
  fireEvent.focus(box);
  expect(box.getAttribute('aria-expanded')).toBe('true');
  expect(names()).toEqual(['GnollVD 1/2', 'GoblinVD 1/4', 'Orco']);
});

test('typing narrows the list, ignoring case and accents, and activates the first', () => {
  const { box } = setup({ items: [{ id: 'd', name: 'Dragón' }, ...items] });
  fireEvent.input(box, { target: { value: 'DRAGON' } });
  expect(names()).toEqual(['Dragón']);
  expect(box.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option').id);
});

test('shows the icon, the name and the detail of each result', () => {
  const { box } = setup();
  fireEvent.input(box, { target: { value: 'gob' } });
  const option = screen.getByRole('option');
  expect(option.querySelector('img')?.getAttribute('src')).toBe('/g.svg');
  expect(option.querySelector('img')?.getAttribute('alt')).toBe('');
  expect(option.textContent).toBe('GoblinVD 1/4');
  fireEvent.input(box, { target: { value: 'orco' } });
  const bare = screen.getByRole('option');
  expect(bare.querySelector('img')).toBeNull();
  expect(bare.querySelectorAll('span')).toHaveLength(1);
});

test('arrows walk the list and wrap; Enter picks the active one and closes', () => {
  const { box, onPick, list } = setup();
  fireEvent.focus(box);
  const activeName = () =>
    document.getElementById(box.getAttribute('aria-activedescendant') ?? '')?.textContent;
  expect(activeName()).toBe('GnollVD 1/2');
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  expect(activeName()).toBe('GoblinVD 1/4');
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  expect(activeName()).toBe('GnollVD 1/2');
  fireEvent.keyDown(box, { key: 'ArrowUp' });
  expect(activeName()).toBe('Orco');
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(onPick).toHaveBeenCalledExactlyOnceWith(items[2]);
  expect(box.value).toBe('Orco');
  expect(list()).toBeNull();
});

test('the arrow keys do not move the cursor of the text and open a closed list', () => {
  const { box, list } = setup();
  expect(fireEvent.keyDown(box, { key: 'ArrowDown' })).toBe(false);
  expect(list()).not.toBeNull();
  expect(fireEvent.keyDown(box, { key: 'ArrowUp' })).toBe(false);
  expect(fireEvent.keyDown(box, { key: 'a' })).toBe(true);
});

test('Escape closes the list and keeps what was typed', () => {
  const { box, list } = setup();
  fireEvent.input(box, { target: { value: 'g' } });
  expect(fireEvent.keyDown(box, { key: 'Escape' })).toBe(false);
  expect(list()).toBeNull();
  expect(box.value).toBe('g');
});

test('Enter without a list picks nothing and is left alone', () => {
  const { box, onPick } = setup();
  expect(fireEvent.keyDown(box, { key: 'Enter' })).toBe(true);
  expect(onPick).not.toHaveBeenCalled();
  fireEvent.input(box, { target: { value: 'zzz' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(onPick).not.toHaveBeenCalled();
});

test('a tap picks, the mouse marks the active one, and pressing keeps the focus on the box', () => {
  const { box, onPick } = setup();
  fireEvent.focus(box);
  const option = screen.getAllByRole('option')[1] as HTMLElement;
  fireEvent.mouseEnter(option);
  expect(box.getAttribute('aria-activedescendant')).toBe(option.id);
  expect(fireEvent.mouseDown(option)).toBe(false);
  fireEvent.click(option);
  expect(onPick).toHaveBeenCalledExactlyOnceWith(items[0]);
  expect(box.value).toBe('Goblin');
});

test('leaving the box closes the list', () => {
  const { box, list } = setup();
  fireEvent.focus(box);
  fireEvent.blur(box);
  expect(list()).toBeNull();
});

test('says there are no results, only while it is open', () => {
  const { box } = setup();
  expect(screen.getByRole('status').textContent).toBe('');
  fireEvent.input(box, { target: { value: 'zzz' } });
  expect(screen.getByRole('status').textContent).toBe('Sin resultados');
  expect(box.getAttribute('aria-expanded')).toBe('false');
  expect(box.getAttribute('aria-activedescendant')).toBeNull();
  fireEvent.input(box, { target: { value: 'orco' } });
  expect(screen.getByRole('status').textContent).toBe('');
});

test('cuts at the limit and says to type more', () => {
  const many = Array.from({ length: 12 }, (_, n) => ({ id: `${n}`, name: `Bicho ${n}` }));
  const { box } = setup({ items: many, limit: 5 });
  fireEvent.focus(box);
  expect(names()).toHaveLength(5);
  expect(screen.getByRole('status').textContent).toBe('Mostrando 5 de 12: escribe para afinar.');
});

test('cuts at thirty by default', () => {
  const many = Array.from({ length: 31 }, (_, n) => ({ id: `${n}`, name: `Bicho ${n}` }));
  const { box } = setup({ items: many });
  fireEvent.focus(box);
  expect(names()).toHaveLength(30);
});

test('marks the chosen item as selected', () => {
  const { box } = setup({ selectedKey: 'b' });
  fireEvent.focus(box);
  const selected = screen.getAllByRole('option').map((o) => o.getAttribute('aria-selected'));
  expect(selected).toEqual(['true', 'false', 'false']);
});

test('no item is selected when there is no chosen key', () => {
  const { box } = setup();
  fireEvent.focus(box);
  expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-selected'))).toEqual([
    'false',
    'false',
    'false',
  ]);
});

test('can be disabled', () => {
  const { box } = setup({ disabled: true });
  expect(box.disabled).toBe(true);
});

test('is enabled unless it is told otherwise', () => {
  expect(setup().box.disabled).toBe(false);
});
