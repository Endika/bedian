export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'bedian.theme';

const NEXT: Record<ThemeChoice, ThemeChoice> = { system: 'light', light: 'dark', dark: 'system' };

function isThemeChoice(value: string | null): value is ThemeChoice {
  return Object.hasOwn(NEXT, String(value));
}

export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readThemeChoice(storage: Pick<Storage, 'getItem'> | null): ThemeChoice {
  // Stryker disable next-line ConditionalExpression: without the guard, null storage throws into the catch and returns the same
  if (!storage) return 'system';
  try {
    const stored = storage.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

export function saveThemeChoice(
  storage: Pick<Storage, 'setItem'> | null,
  choice: ThemeChoice,
): void {
  // Stryker disable next-line ConditionalExpression: without the guard, null storage throws into the catch and returns the same
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Private browsing may refuse writes; the choice still applies for this visit.
  }
}

export function nextThemeChoice(choice: ThemeChoice): ThemeChoice {
  return NEXT[choice];
}

export function applyThemeChoice(root: HTMLElement, choice: ThemeChoice): void {
  if (choice === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', choice);
  }
}
