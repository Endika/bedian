import { fireEvent, screen } from '@testing-library/preact';

/** The game master's row of map tools is shut until asked for. */
export function openMapTools() {
  const opener = screen.queryByRole('button', { name: 'Herramientas del mapa', expanded: false });
  if (opener) fireEvent.click(opener);
}
