/** A rolled parchment closed with a wax seal. */
export function ScrollArt({ size }: { size: number }) {
  return (
    <svg class="scroll-art" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <path class="scroll-paper" d="M12 17c12-3 28 3 40 0v28c-12 3-28-3-40 0Z" />
      <path class="scroll-ink" d="M18 26c9-1 19 2 28 1M18 33h9M37 34h9" />
      <g class="scroll-roll">
        <rect x="7" y="11" width="50" height="9" rx="4.5" />
        <rect x="7" y="44" width="50" height="9" rx="4.5" />
        <path d="M11 15.5h9M44 48.5h9" />
      </g>
      <g class="scroll-seal">
        <path d="M32 27.5c3-1.500 4.500.5 6.500 1.500s1.500 3 2 5-1.500 3-2 5-3.500 1.500-5.500 2.500-3.500-1-5.500-2-1-3.500-2-5.500 1.500-3 2-5 3-.5 4.500-1.500Z" />
        <path class="scroll-seal-mark" d="m32.500 30 4 7h-8Z" />
      </g>
    </svg>
  );
}

export function RavenArt() {
  return (
    <svg class="raven-art" viewBox="0 0 64 40" width="64" height="40" aria-hidden="true">
      <path d="M2 27c8-1 13-3 17-8C15 13 14 7 16 1c7 3 13 8 17 15 4 0 8 0 11-2 4-2 8-1 10 2l8 3-8 1c-2 6-9 10-18 10-6 0-11-1-16 0-5 2-10 2-18-3Z" />
      <rect class="raven-letter" x="33" y="31" width="13" height="6" rx="2" />
    </svg>
  );
}
