import { useState } from 'preact/hooks';
import {
  applyThemeChoice,
  browserStorage,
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
      onClick={cycle}
    >
      {LABELS[choice]}
    </button>
  );
}
