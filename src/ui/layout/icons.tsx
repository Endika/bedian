import type { ComponentChildren } from 'preact';

type IconName =
  | 'd20'
  | 'master'
  | 'rules'
  | 'group'
  | 'levels'
  | 'clock'
  | 'sealed'
  | 'sealed-checked'
  | 'tampered'
  | 'unchecked'
  | 'hand'
  | 'send'
  | 'play'
  | 'pause'
  | 'sound'
  | 'muted';

const PATHS: Record<IconName, ComponentChildren> = {
  d20: (
    <>
      <path d="M12 2 21 7v10l-9 5-9-5V7Z" />
      <path d="M12 6.5 17 15H7Z" />
      <path d="M12 6.5V2M17 15l4 2M7 15l-4 2" />
    </>
  ),
  master: (
    <>
      <path d="M4 20 15 9" />
      <path d="m13.5 7.5 3 3M17 4v3M15.5 5.5h3M20 9v2M19 10h2" />
    </>
  ),
  rules: (
    <>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5Z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7.5h6" />
    </>
  ),
  group: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.4c1.8.8 3 2.5 3 5.6" />
    </>
  ),
  levels: <path d="m6 17 6-6 6 6M6 11l6-6 6 6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  sealed: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  'sealed-checked': (
    <>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3M9 15.5l2 2 4-4" />
    </>
  ),
  unchecked: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3M12 14.5v.01M10 17.5h4" />
    </>
  ),
  hand: (
    <>
      <path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V13" />
      <path d="M17 9.5a1.5 1.5 0 0 1 3 0V15c0 3.5-2.5 6-6 6h-1.5c-2 0-3.3-.9-4.5-2.5L4.4 13.7a1.5 1.5 0 0 1 2.3-1.9L8 13" />
    </>
  ),
  send: <path d="M4 12 20 4l-4.5 16-3.5-6.5ZM12 13.5 20 4" />,
  play: <path d="M7 4.5v15L19 12Z" fill="currentColor" />,
  pause: <path d="M7 5h3v14H7ZM14 5h3v14h-3Z" fill="currentColor" />,
  sound: (
    <>
      <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
    </>
  ),
  muted: (
    <>
      <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11M4 3l16 18" />
    </>
  ),
  tampered: (
    <>
      <path d="M12 3 22 20H2Z" />
      <path d="M12 10v4.5M12 17.5v.01" />
    </>
  ),
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      class="icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
