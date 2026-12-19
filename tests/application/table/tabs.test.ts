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

  test('a wide screen has the board as a column, with no tab', () => {
    expect(visibleTabs(false, true, false, false)).toEqual(['chat']);
  });

  test('the copilot has a tab only when there is one', () => {
    expect(visibleTabs(true, true, false, false)).toEqual(['chat', 'copilot']);
    expect(visibleTabs(true, false, false, false)).toEqual(['board', 'chat', 'copilot']);
  });

  test('the sheet has a tab, between the chat and the copilot, only when there is a sheet to read', () => {
    expect(visibleTabs(true, false, true, false)).toEqual(['board', 'chat', 'sheet', 'copilot']);
    expect(visibleTabs(false, true, true, false)).toEqual(['chat', 'sheet']);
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

  test('Home and End go to the first and the last', () => {
    expect(moveTab(tabs, 'chat', 'Home')).toBe('board');
    expect(moveTab(tabs, 'chat', 'End')).toBe('copilot');
  });

  test('any other key moves nothing', () => {
    expect(moveTab(tabs, 'chat', 'Enter')).toBeNull();
  });

  test('a tab that is not offered starts from the edges', () => {
    expect(moveTab(['chat', 'copilot'], 'board', 'ArrowRight')).toBe('chat');
    expect(moveTab(['chat', 'copilot'], 'board', 'ArrowLeft')).toBe('copilot');
  });

  test('without tabs there is nowhere to go', () => {
    expect(moveTab([], 'chat', 'Home')).toBeNull();
  });
});

describe('what is unread', () => {
  const events = [{ seq: 1 }, { seq: 2 }, { seq: 3 }];

  test('counts the events after the last one seen', () => {
    expect(unreadAfter(events, 1)).toBe(2);
  });

  test('the last one seen is not new', () => {
    expect(unreadAfter(events, 3)).toBe(0);
  });

  test('everything is new before the first', () => {
    expect(unreadAfter(events, 0)).toBe(3);
  });
});
