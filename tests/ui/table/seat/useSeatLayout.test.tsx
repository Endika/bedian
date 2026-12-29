import { act, renderHook } from '@testing-library/preact';
import { expect, test } from 'vitest';
import { useSeatLayout } from '../../../../src/ui/table/seat/useSeatLayout';

const layout = (wide: boolean) =>
  renderHook(() => useSeatLayout(wide, { copilot: false, sheet: true, fighting: true })).result;

test('the sheet takes the place of the board on a small screen until the chat is back', () => {
  const seat = layout(false);
  expect(seat.current).toMatchObject({ boardVisible: true, sheetAlone: false });
  act(() => seat.current.openTab('sheet'));
  expect(seat.current).toMatchObject({ boardVisible: false, sheetAlone: true });
  act(() => seat.current.openTab('chat'));
  expect(seat.current).toMatchObject({ boardVisible: true, sheetAlone: false });
});

test('the board spread over a small screen is not covered by the sheet', () => {
  const seat = layout(false);
  act(() => seat.current.openTab('sheet'));
  act(() => seat.current.setSplit('board'));
  expect(seat.current).toMatchObject({ boardVisible: true, sheetAlone: false });
});

test('on a wide screen the sheet is beside the board', () => {
  const seat = layout(true);
  act(() => seat.current.openTab('sheet'));
  expect(seat.current).toMatchObject({ boardVisible: true, sheetAlone: false });
});
