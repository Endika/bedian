import type { ComponentChildren } from 'preact';

type Props = {
  shown: boolean;
  /** While the chat is spread over the whole table, the board takes no focus. */
  inert: boolean;
  /** Null when the map has not given way to the chat. */
  onEnlarge: (() => void) | null;
  children: ComponentChildren;
};

/** Where the map has given way to the reader, a tap brings it back. */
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
