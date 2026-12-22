import { cleanup, render } from '@testing-library/preact';
import { createRef } from 'preact';
import { afterEach, expect, test } from 'vitest';
import { DieToken } from '../../../src/ui/dice/DieToken';

afterEach(cleanup);

test('shows the first letter of the piece, in capitals', () => {
  const { container } = render(
    <DieToken piece={{ label: 'aldara', side: 'party', face: null }} elementRef={createRef()} />,
  );
  expect(container.querySelector('.die-token')?.textContent).toBe('A');
});

test('shows a question mark for a piece with no label', () => {
  const { container } = render(
    <DieToken piece={{ label: '', side: 'party', face: null }} elementRef={createRef()} />,
  );
  expect(container.querySelector('.die-token')?.textContent).toBe('?');
});
