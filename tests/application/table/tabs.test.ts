import { describe, expect, test } from 'vitest';
import {
  moveTab,
  shownTab,
  type TableTab,
  unreadAfter,
  visibleTabs,
} from '../../../src/application/table/tabs';

describe('the tabs on offer', () => {
  test('a narrow screen has the board as a tab', () => {
    expect(visibleTabs(false, false, false, false)).toEqual(['board', 'chat']);
  });

  test('the combat has a tab, after the board, only on a narrow screen and while there is one', () => {
    expect(visibleTabs(true, false, true, true)).toEqual([
      'board',
      'combat',
      'chat',
      'sheet',
      'copilot',
    ]);
    expect(visibleTabs(false, false, false, true)).toEqual(['board', 'combat', 'chat']);
    expect(visibleTabs(false, true, true, true)).toEqual(['chat', 'sheet']);
  });
});

describe('the tab shown', () => {
  const tabs: readonly TableTab[] = ['chat', 'copilot'];

  test('is the one chosen when it is on offer', () => {
    expect(shownTab('copilot', tabs)).toBe('copilot');
  });

  test('is the chat when the one chosen is gone', () => {
    expect(shownTab('board', tabs)).toBe('chat');
    expect(shownTab('copilot', ['chat'])).toBe('chat');
  });
});

describe('the arrow keys', () => {
  const tabs: readonly TableTab[] = ['board', 'chat', 'copilot'];

  test('go to the next tab and wrap at the end', () => {
    expect(moveTab(tabs, 'board', 'ArrowRight')).toBe('chat');
    expect(moveTab(tabs, 'copilot', 'ArrowRight')).toBe('board');
  });

  test('go to the previous tab and wrap at the start', () => {
    expect(moveTab(tabs, 'copilot', 'ArrowLeft')).toBe('chat');
    expect(moveTab(tabs, 'board', 'ArrowLeft')).toBe('copilot');
  });

  test('any other key moves nothing', () => {
    expect(moveTab(tabs, 'chat', 'Enter')).toBeNull();
  });
});

describe('what is unread', () => {
  const events = [{ seq: 1 }, { seq: 2 }, { seq: 3 }];

  test('counts the events after the last one seen', () => {
    expect(unreadAfter(events, 1)).toBe(2);
  });
});
