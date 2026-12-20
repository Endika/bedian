import type { ComponentChildren } from 'preact';
import type { ToolId } from '../../application/board/editor/tools';

type EditorIconName =
  | ToolId
  | 'undo'
  | 'redo'
  | 'zoomIn'
  | 'zoomOut'
  | 'fit'
  | 'properties'
  | 'help'
  | 'close'
  | 'minimap'
  | 'center'
  | 'eye'
  | 'secrets'
  | 'search'
  | 'fog'
  | 'pieces'
  | 'plus'
  | 'back'
  | 'choose'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'free'
  | 'walk';

const DASHED = { 'stroke-dasharray': '3 2.6' };

const PATHS: Record<EditorIconName, ComponentChildren> = {
  select: <path d="M5.5 3.5 18.5 11l-5.6 1.6-2.4 5.9Z" />,
  wall: <path d="M3 5.5h18v13H3ZM3 12h18M9 5.5V12M15 12v6.5" />,
  door: (
    <>
      <path d="M6.5 20.5v-17h11v17M3.5 20.5h17" />
      <path d="M14.5 12.5h.01" stroke-width="2.6" />
    </>
  ),
  window: <path d="M5 4h14v16H5ZM12 4v16M5 12h14" />,
  secretDoor: (
    <>
      <path d="M6.5 20.5v-17h11v17" {...DASHED} />
      <path d="M3.5 20.5h17" />
    </>
  ),
  shape: (
    <>
      <path d="M3.5 20.5 12 12" />
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" />
      <circle cx="14.5" cy="9.5" r="1.2" />
    </>
  ),
  eraser: <path d="m15 4 5.5 5.5L11 19H6l-3-3ZM8.5 10.5l6 6M11 19h10" />,
  terrain: <path d="m2.5 19 6.5-10 4 5.5 2.5-3 6 7.5ZM7 19l3-4.5M14.5 19l2-2.6" />,
  floor: <path d="M3.5 3.5h7v7h-7ZM13.5 3.5h7v7h-7ZM3.5 13.5h7v7h-7ZM13.5 13.5h7v7h-7Z" />,
  zone: (
    <>
      <path d="M4 4h16v16H4Z" {...DASHED} />
      <path d="M8 14.5 14.5 8M9.5 18 18 9.5" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </>
  ),
  token: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="9.5" r="2.5" />
      <path d="M7.5 17c.9-2 2.5-3 4.5-3s3.6 1 4.5 3" />
    </>
  ),
  prop: <path d="M4 9.5h16v3H4ZM6 12.5v7M18 12.5v7M4 9.5l2-4h12l2 4" />,
  ambience: <path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0" />,
  free: <path d="M3 12h13M12 7l5 5-5 5M20.5 4.5v15" />,
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  redo: <path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />,
  zoomIn: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m20 20-4.8-4.8M7.5 10.5h6M10.5 7.5v6" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m20 20-4.8-4.8M7.5 10.5h6" />
    </>
  ),
  fit: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9Z" />,
  properties: (
    <>
      <path d="M4 7h9M18 7h2M4 17h2M11 17h9" />
      <circle cx="15.5" cy="7" r="2.3" />
      <circle cx="8.5" cy="17" r="2.3" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.4M12 17h.01" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  minimap: <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2ZM9 4v14M15 6v14" />,
  center: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  secrets: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5.5 5.5M10.5 7.5v3.5M10.5 13.6v.1" />
    </>
  ),
  search: (
    <>
      <path d="M2.5 14.5S6 9 12 9s9.5 5.5 9.5 5.5S18 20 12 20s-9.5-5.5-9.5-5.5Z" />
      <circle cx="12" cy="14.5" r="2.5" />
      <path d="M12 3v2.5M5.2 5.2l1.5 2.2M18.8 5.2l-1.5 2.2" />
    </>
  ),
  fog: (
    <>
      <path d="M7 15.5a4 4 0 0 1 .6-7.9 5 5 0 0 1 9.4 1.3 3.3 3.3 0 0 1 .4 6.6Z" />
      <path d="M5 19.5h9M10 22h9" />
    </>
  ),
  pieces: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 19c.8-3.4 3-5 6-5s5.2 1.6 6 5M16.5 5.2a3.5 3.5 0 0 1 0 5.6M18 14.3c1.7.6 2.9 2.2 3.5 4.7" />
    </>
  ),
  walk: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8.5 5 3.5-5 3.5Z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />,
  choose: (
    <>
      <path d="M4 4h16v16H4Z" {...DASHED} />
      <path d="m9 8 7 3.4-3 1-1 3Z" />
    </>
  ),
  copy: (
    <>
      <path d="M8 8h12v12H8Z" />
      <path d="M16 8V4H4v12h4" />
    </>
  ),
  cut: (
    <>
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M7.7 16.2 18 4M16.3 16.2 6 4" />
    </>
  ),
  paste: (
    <>
      <path d="M9 4h6v3H9ZM15 5.5h2.5V21h-11V5.5H9" />
      <path d="M9.5 12h5M9.5 16h5" />
    </>
  ),
};

/** The icons of the map editor, drawn on the same 24 px grid and stroke as the rest of the app. */
export function EditorIcon({ name, size = 22 }: { name: EditorIconName; size?: number }) {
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
