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

type Over = {
  items?: Item[];
  selectedKey?: string | null;
  limit?: number;
  disabled?: boolean;
  hiddenLabel?: string;
  clearOnPick?: boolean;
  query?: string;
  onQuery?: (text: string) => void;
};

const view = (over: Over, onPick: (item: Item) => void) => (
  <SearchCombobox
    label="Buscar"
    hiddenLabel={over.hiddenLabel}
    items={over.items ?? items}
    keyOf={(item) => item.id}
    textOf={(item) => item.name}
    describe={(item) => ({ icon: item.icon, detail: item.detail })}
    selectedKey={over.selectedKey}
    limit={over.limit}
    disabled={over.disabled}
    clearOnPick={over.clearOnPick}
    query={over.query}
    onQuery={over.onQuery}
    onPick={onPick}
  />
);

function setup(over: Over = {}) {
  const onPick = vi.fn();
  const { rerender } = render(view(over, onPick));
  const box = screen.getByRole('combobox', { name: /Buscar/ }) as HTMLInputElement;
  const list = () => screen.queryByRole('listbox');
  const again = (next: Over) => rerender(view(next, onPick));
  return { box, onPick, list, again };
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

const activeName = (box: HTMLElement) =>
  document.getElementById(box.getAttribute('aria-activedescendant') ?? '')?.textContent;

test('arrows walk the list from no highlight and wrap; Enter picks the active one and closes', () => {
  const { box, onPick, list } = setup();
  fireEvent.focus(box);
  expect(box.getAttribute('aria-activedescendant')).toBeNull();
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  expect(activeName(box)).toBe('GnollVD 1/2');
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  expect(activeName(box)).toBe('GoblinVD 1/4');
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  expect(activeName(box)).toBe('GnollVD 1/2');
  fireEvent.keyDown(box, { key: 'ArrowUp' });
  expect(activeName(box)).toBe('Orco');
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(onPick).toHaveBeenCalledExactlyOnceWith(items[2]);
  expect(box.value).toBe('Orco');
  expect(list()).toBeNull();
});

test('ArrowUp from no highlight goes to the last result', () => {
  const { box } = setup();
  fireEvent.focus(box);
  fireEvent.keyDown(box, { key: 'ArrowUp' });
  expect(activeName(box)).toBe('Orco');
});

test('reopening after a pick starts with nothing highlighted and Enter picks nothing', () => {
  const { box, onPick } = setup();
  fireEvent.focus(box);
  fireEvent.click(screen.getAllByRole('option')[2] as HTMLElement);
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  expect(box.getAttribute('aria-activedescendant')).toBeNull();
  onPick.mockClear();
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(onPick).not.toHaveBeenCalled();
});

test('a highlight past the end of a shorter list is dropped, and Enter does not throw', () => {
  const { box, onPick, again } = setup();
  fireEvent.focus(box);
  fireEvent.keyDown(box, { key: 'ArrowUp' });
  expect(activeName(box)).toBe('Orco');
  again({ items: [items[1] as Item] });
  expect(box.getAttribute('aria-activedescendant')).toBeNull();
  expect(() => fireEvent.keyDown(box, { key: 'Enter' })).not.toThrow();
  expect(onPick).not.toHaveBeenCalled();
});

test('a highlight equal to the new length is dropped as well', () => {
  const { box, again } = setup();
  fireEvent.focus(box);
  fireEvent.keyDown(box, { key: 'ArrowUp' });
  expect(activeName(box)).toBe('Orco');
  again({ items: [items[0] as Item, items[1] as Item] });
  expect(box.getAttribute('aria-activedescendant')).toBeNull();
});

test('the arrow keys do not move the cursor of the text and open a closed list', () => {
  const { box, list } = setup();
  expect(fireEvent.keyDown(box, { key: 'ArrowDown' })).toBe(false);
  expect(list()).not.toBeNull();
  expect(fireEvent.keyDown(box, { key: 'ArrowUp' })).toBe(false);
  expect(fireEvent.keyDown(box, { key: 'a' })).toBe(true);
});

test('the arrow keys scroll the active option into view, the mouse does not', () => {
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
  const { box } = setup();
  fireEvent.focus(box);
  fireEvent.mouseEnter(screen.getAllByRole('option')[1] as HTMLElement);
  expect(scroll).not.toHaveBeenCalled();
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
  expect(scroll.mock.contexts.at(-1)).toBe(
    document.getElementById(box.getAttribute('aria-activedescendant') as string),
  );
  scroll.mockClear();
  fireEvent.mouseEnter(screen.getAllByRole('option')[0] as HTMLElement);
  expect(scroll).not.toHaveBeenCalled();
  fireEvent.keyDown(box, { key: 'Escape' });
  fireEvent.blur(box);
  expect(scroll).not.toHaveBeenCalled();
  scroll.mockRestore();
});

test('a list closed by Escape does not scroll again on the next render', () => {
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
  const { box } = setup();
  fireEvent.focus(box);
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  scroll.mockClear();
  fireEvent.keyDown(box, { key: 'Escape' });
  fireEvent.input(box, { target: { value: '' } });
  fireEvent.keyDown(box, { key: 'Escape' });
  expect(scroll).not.toHaveBeenCalled();
  scroll.mockRestore();
});

test('Escape closes an open list and keeps what was typed; closed, it is left alone', () => {
  const { box, list } = setup();
  expect(fireEvent.keyDown(box, { key: 'Escape' })).toBe(true);
  fireEvent.input(box, { target: { value: 'g' } });
  expect(fireEvent.keyDown(box, { key: 'Escape' })).toBe(false);
  expect(list()).toBeNull();
  expect(box.value).toBe('g');
});

test('Enter never submits a form, with the list open or not, and picks nothing without a highlight', () => {
  const { box, onPick } = setup();
  expect(fireEvent.keyDown(box, { key: 'Enter' })).toBe(false);
  fireEvent.focus(box);
  expect(fireEvent.keyDown(box, { key: 'Enter' })).toBe(false);
  fireEvent.input(box, { target: { value: 'zzz' } });
  expect(fireEvent.keyDown(box, { key: 'Enter' })).toBe(false);
  expect(onPick).not.toHaveBeenCalled();
});

test('typing then Enter picks the first result', () => {
  const { box, onPick } = setup();
  fireEvent.input(box, { target: { value: 'g' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(onPick).toHaveBeenCalledExactlyOnceWith(items[1]);
});

test('the hidden part of the label names the box and its list', () => {
  const { box } = setup({ hiddenLabel: 'a la plaza 1' });
  fireEvent.focus(box);
  expect(screen.getByRole('combobox', { name: 'Buscar a la plaza 1' })).toBeTruthy();
  expect(screen.getByRole('listbox', { name: 'Buscar a la plaza 1' })).toBeTruthy();
});

test('can empty the box after a pick', () => {
  const { box, onPick } = setup({ clearOnPick: true });
  fireEvent.focus(box);
  fireEvent.click(screen.getAllByRole('option')[0] as HTMLElement);
  expect(box.value).toBe('');
  expect(onPick).toHaveBeenCalledOnce();
});

test('shows the text the caller owns and tells what is typed', () => {
  const onQuery = vi.fn();
  const { box, again } = setup({ query: 'orc', onQuery });
  fireEvent.focus(box);
  expect(names()).toEqual(['Orco']);
  fireEvent.input(box, { target: { value: 'gno' } });
  expect(onQuery).toHaveBeenCalledExactlyOnceWith('gno');
  expect(box.value).toBe('orc');
  again({ query: 'gno', onQuery });
  expect(names()).toEqual(['GnollVD 1/2']);
});

test('tells a pick to the caller that owns the text', () => {
  const onQuery = vi.fn();
  const { box } = setup({ query: '', onQuery });
  fireEvent.focus(box);
  fireEvent.click(screen.getAllByRole('option')[2] as HTMLElement);
  expect(onQuery).toHaveBeenCalledExactlyOnceWith('Orco');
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
