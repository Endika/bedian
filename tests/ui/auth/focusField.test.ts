import { afterEach, expect, test } from 'vitest';
import { focusField } from '../../../src/ui/auth/focusField';

afterEach(() => {
  document.body.innerHTML = '';
});

test('puts the focus on the element with that id', () => {
  document.body.innerHTML = '<input id="a" />';
  focusField('a');
  expect(document.activeElement).toBe(document.getElementById('a'));
});

test('an id that is not there changes nothing', () => {
  document.body.innerHTML = '<input id="a" />';
  document.getElementById('a')?.focus();
  expect(() => focusField('missing')).not.toThrow();
  expect(document.activeElement).toBe(document.getElementById('a'));
});
