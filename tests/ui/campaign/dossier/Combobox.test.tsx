import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Combobox } from '../../../../src/ui/campaign/dossier/Combobox';

afterEach(cleanup);

const OPTIONS = [
  { id: 'goblin', label: 'Goblin', detail: 'VD 1/4' },
  { id: 'bandit', label: 'Bandido' },
  { id: 'gul', label: 'Gul', detail: 'VD 2' },
];

function Harness({ onPick }: { onPick(id: string): void }) {
  const [query, setQuery] = useState('');
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <Combobox
        id="box"
        label="Buscar"
        hint="Escribe un nombre."
        query={query}
        options={OPTIONS}
        summary="3 resultados."
        onQuery={setQuery}
        onPick={(option) => onPick(option.id)}
      />
    </form>
  );
}

const box = () => screen.getByRole('combobox', { name: 'Buscar' }) as HTMLInputElement;
const list = () => document.getElementById('box-list') as HTMLElement;
const typeIn = (value: string) => fireEvent.input(box(), { target: { value } });
const key = (name: string) => fireEvent.keyDown(box(), { key: name });

describe('Combobox', () => {
  test('is a closed combobox until something is typed', () => {
    render(<Harness onPick={() => {}} />);
    expect(box().getAttribute('aria-expanded')).toBe('false');
    expect(box().getAttribute('aria-controls')).toBe('box-list');
    expect(box().getAttribute('aria-describedby')).toBe('box-hint');
    expect(list().hidden).toBe(true);
    expect(screen.getByText('Escribe un nombre.')).toBeTruthy();
  });

  test('typing opens the list of options with their detail and the summary', () => {
    render(<Harness onPick={() => {}} />);
    typeIn('g');
    expect(box().getAttribute('aria-expanded')).toBe('true');
    expect(list().hidden).toBe(false);
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'GoblinVD 1/4',
      'Bandido',
      'GulVD 2',
    ]);
    expect(screen.getByText('3 resultados.')).toBeTruthy();
  });

  test('opening the list scrolls it clear of what covers it, when the browser can', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      render(<Harness onPick={() => {}} />);
      expect(scroll).not.toHaveBeenCalled();
      typeIn('g');
      expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
    } finally {
      // @ts-expect-error jsdom has none, and the test above leaves it as it was
      delete Element.prototype.scrollIntoView;
    }
  });

  test('blank typing keeps it closed', () => {
    render(<Harness onPick={() => {}} />);
    typeIn('   ');
    expect(box().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('3 resultados.')).toBeNull();
  });

  test('the arrows walk the options round and name the active one', () => {
    render(<Harness onPick={() => {}} />);
    typeIn('g');
    const active = () => box().getAttribute('aria-activedescendant');
    expect(active()).toBeNull();
    key('ArrowDown');
    expect(active()).toBe('box-option-0');
    key('ArrowDown');
    expect(active()).toBe('box-option-1');
    key('ArrowUp');
    key('ArrowUp');
    expect(active()).toBe('box-option-2');
    key('ArrowDown');
    expect(active()).toBe('box-option-0');
    expect(screen.getAllByRole('option')[0]!.getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByRole('option')[1]!.getAttribute('aria-selected')).toBe('false');
  });

  test('enter picks the active option, empties the box and never submits the form', () => {
    const picked = vi.fn();
    const submitted = vi.fn();
    render(
      <form onSubmit={submitted}>
        <Harness onPick={picked} />
      </form>,
    );
    typeIn('g');
    key('ArrowDown');
    key('ArrowDown');
    expect(fireEvent.keyDown(box(), { key: 'Enter' })).toBe(false);
    expect(picked).toHaveBeenCalledWith('bandit');
    expect(box().value).toBe('');
    expect(box().getAttribute('aria-expanded')).toBe('false');
    expect(submitted).not.toHaveBeenCalled();
  });

  test('enter with none active, or with the list closed, picks nothing', () => {
    const picked = vi.fn();
    render(<Harness onPick={picked} />);
    typeIn('g');
    expect(fireEvent.keyDown(box(), { key: 'Enter' })).toBe(false);
    key('ArrowDown');
    key('Escape');
    key('Enter');
    expect(picked).not.toHaveBeenCalled();
  });

  test('escape closes the list and keeps what was typed', () => {
    render(<Harness onPick={() => {}} />);
    typeIn('g');
    key('ArrowDown');
    expect(fireEvent.keyDown(box(), { key: 'Escape' })).toBe(false);
    expect(box().getAttribute('aria-expanded')).toBe('false');
    expect(box().getAttribute('aria-activedescendant')).toBeNull();
    expect(box().value).toBe('g');
  });

  test('escape with the list closed is left alone, and other keys too', () => {
    render(<Harness onPick={() => {}} />);
    expect(fireEvent.keyDown(box(), { key: 'Escape' })).toBe(true);
    typeIn('g');
    expect(fireEvent.keyDown(box(), { key: 'a' })).toBe(true);
  });

  test('an arrow reopens a closed list', () => {
    render(<Harness onPick={() => {}} />);
    typeIn('g');
    key('Escape');
    key('ArrowDown');
    expect(box().getAttribute('aria-expanded')).toBe('true');
  });

  test('clicking an option picks it', () => {
    const picked = vi.fn();
    render(<Harness onPick={picked} />);
    typeIn('g');
    expect(fireEvent.mouseDown(screen.getByRole('option', { name: /Gul/ }))).toBe(false);
    fireEvent.click(screen.getByRole('option', { name: /Gul/ }));
    expect(picked).toHaveBeenCalledWith('gul');
    expect(box().value).toBe('');
  });

  test('leaving the box closes the list', () => {
    render(<Harness onPick={() => {}} />);
    typeIn('g');
    fireEvent.blur(box());
    expect(box().getAttribute('aria-expanded')).toBe('false');
  });

  test('without options the arrows have nowhere to go', () => {
    render(
      <Combobox
        id="box"
        label="Buscar"
        query="zz"
        options={[]}
        summary="Nada."
        disabled
        onQuery={() => {}}
        onPick={() => {}}
      />,
    );
    expect(box().disabled).toBe(true);
    expect(box().hasAttribute('aria-describedby')).toBe(false);
    key('ArrowDown');
    expect(box().getAttribute('aria-activedescendant')).toBeNull();
  });
});
