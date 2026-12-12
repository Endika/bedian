import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { browserStorage } from '../../application/shared/storage';
import {
  applyThemeChoice,
  nextThemeChoice,
  readThemeChoice,
  saveThemeChoice,
  type ThemeChoice,
} from '../../application/theme/theme';

const LABELS: Record<ThemeChoice, string> = {
  system: 'sistema',
  light: 'claro',
  dark: 'oscuro',
};

const ICONS: Record<ThemeChoice, ComponentChildren> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
    </>
  ),
  dark: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />,
  system: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17Z" fill="currentColor" />
    </>
  ),
};

export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>(() => readThemeChoice(browserStorage()));

  const cycle = () => {
    const next = nextThemeChoice(choice);
    saveThemeChoice(browserStorage(), next);
    applyThemeChoice(document.documentElement, next);
    setChoice(next);
  };

  return (
    <button
      type="button"
      class="theme-toggle"
      aria-label={`Tema: ${LABELS[choice]}`}
      title={`Tema: ${LABELS[choice]}`}
      onClick={cycle}
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        {ICONS[choice]}
      </svg>
    </button>
  );
}
