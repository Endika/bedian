import type { ComponentChildren } from 'preact';

type Props = {
  shown: boolean;
  /** Whether the person reads the chat over the whole table, so that the board takes no focus. */
  inert: boolean;
  /** Makes the map whole again, or null when it has not given way to the chat. */
  onEnlarge: (() => void) | null;
  children: ComponentChildren;
};

/** The place of the board at the table. Where the map has given way to who reads, a tap on it brings it back. */
export function BoardArea({ shown, inert, onEnlarge, children }: Props) {
  return (
    <section
      class="table-panel table-board-area"
      id="table-panel-board"
      aria-label="Tablero"
      data-shown={shown}
      inert={inert}
    >
      {onEnlarge ? (
        <button
          type="button"
          class="table-map-back"
          aria-label="Agrandar el mapa"
          onClick={onEnlarge}
        />
      ) : null}
      {children}
    </section>
  );
}
