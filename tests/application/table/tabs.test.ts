import { describe, expect, test } from 'vitest';
import {
  moveTab,
  shownTab,
  type TableTab,
  unreadAfter,
  visibleTabs,
} from '../../../src/application/table/tabs';

describe('the tabs on offer', () => {
  test('the chat always, then the sheet when there is one to read and the copilot', () => {
    expect(visibleTabs(false, false)).toStrictEqual(['chat']);
    expect(visibleTabs(true, false)).toStrictEqual(['chat', 'copilot']);
    expect(visibleTabs(true, true)).toStrictEqual(['chat', 'sheet', 'copilot']);
  });
});

describe('the tab shown', () => {
  const tabs: readonly TableTab[] = ['chat', 'copilot'];

  test('is the one chosen when it is on offer', () => {
    expect(shownTab('copilot', tabs)).toBe('copilot');
  });

  test('is the chat when the one chosen is gone', () => {
    expect(shownTab('sheet', tabs)).toBe('chat');
    expect(shownTab('copilot', ['chat'])).toBe('chat');
  });
});

describe('the arrow keys', () => {
  const tabs: readonly TableTab[] = ['sheet', 'chat', 'copilot'];

  test('go to the next tab and wrap at the end', () => {
    expect(moveTab(tabs, 'sheet', 'ArrowRight')).toBe('chat');
    expect(moveTab(tabs, 'copilot', 'ArrowRight')).toBe('sheet');
  });

  test('go to the previous tab and wrap at the start', () => {
    expect(moveTab(tabs, 'copilot', 'ArrowLeft')).toBe('chat');
    expect(moveTab(tabs, 'sheet', 'ArrowLeft')).toBe('copilot');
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
