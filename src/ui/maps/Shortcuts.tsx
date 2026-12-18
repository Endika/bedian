import { TOOL_KEYS } from '../../application/board/editor/keyboard';
import { TOOL_LABELS, TOOL_ORDER, type ToolId } from '../../application/board/editor/tools';

/** A shortcut: the keys of each way to give it (each way is keys pressed together), and what it does. */
type Shortcut = { keys: string[][]; does: string };

const LETTER_OF = Object.fromEntries(
  Object.entries(TOOL_KEYS).map(([letter, tool]) => [tool, letter.toUpperCase()]),
) as Record<ToolId, string>;

const GROUPS: readonly { title: string; shortcuts: readonly Shortcut[] }[] = [
  {
    title: 'El plano',
    shortcuts: [
      { keys: [['Flechas']], does: 'Mueven el cursor por las casillas y dicen qué hay en ellas.' },
      { keys: [['+'], ['−']], does: 'Acercan y alejan; también la rueda, donde esté el puntero.' },
      { keys: [['0']], does: 'Encaja el plano entero en la pantalla.' },
      {
        keys: [['Espacio', 'arrastrar']],
        does: 'Mueve el plano, como el botón central del ratón o dos dedos, que también acercan y alejan.',
      },
    ],
  },
  {
    title: 'Herramientas',
    shortcuts: TOOL_ORDER.map((tool) => ({ keys: [[LETTER_OF[tool]]], does: TOOL_LABELS[tool] })),
  },
  {
    title: 'Muros, puertas, ventanas y formas',
    shortcuts: [
      {
        keys: [['Mayús', 'flecha']],
        does: 'Pone la herramienta en ese lado de la casilla del cursor: arriba es el norte, a la derecha el este.',
      },
      {
        keys: [['Arrastrar']],
        does: 'Con Formas, traza la línea, el círculo, el arco o el relleno con el puntero o el dedo; con el teclado, usa muros.',
      },
    ],
  },
  {
    title: 'Terreno y suelo',
    shortcuts: [
      { keys: [['Espacio'], ['Intro']], does: 'Pintan la casilla del cursor.' },
      { keys: [['B']], does: 'Cambia el pincel entre 1 y 3 casillas.' },
    ],
  },
  {
    title: 'Elegir, zona, luz, ficha y objetos',
    shortcuts: [
      {
        keys: [['Espacio'], ['Intro']],
        does: 'Eligen o ponen lo que toque en la casilla del cursor.',
      },
      { keys: [['Mayús', 'flecha']], does: 'Mueve la ficha, la luz o el objeto elegido.' },
      { keys: [['R']], does: 'Gira el objeto que llevas en la mano, o el elegido.' },
      { keys: [['Supr']], does: 'Borra lo elegido.' },
      { keys: [['Escape']], does: 'Suelta la elección.' },
    ],
  },
  {
    title: 'Historial',
    shortcuts: [
      { keys: [['Ctrl', 'Z']], does: 'Deshace.' },
      {
        keys: [
          ['Ctrl', 'Y'],
          ['Ctrl', 'Mayús', 'Z'],
        ],
        does: 'Rehacen.',
      },
      { keys: [['?']], does: 'Abre esta ayuda.' },
    ],
  },
];

function Keys({ keys }: { keys: string[][] }) {
  return (
    <>
      {keys.map((combo, at) => (
        <span key={combo.join('+')} class="shortcut-keys">
          {at > 0 ? <span class="shortcut-or"> o </span> : null}
          {combo.map((key, n) => (
            <span key={key}>
              {n > 0 ? '+' : null}
              <kbd>{key}</kbd>
            </span>
          ))}
        </span>
      ))}
    </>
  );
}

/** The keyboard and pointer shortcuts of the editor, as one table per kind of work. */
export function Shortcuts() {
  return (
    <div class="shortcut-groups">
      {GROUPS.map((group) => (
        <table key={group.title} class="shortcut-table">
          <caption>{group.title}</caption>
          <tbody>
            {group.shortcuts.map((shortcut) => (
              <tr key={shortcut.does}>
                <th scope="row">
                  <Keys keys={shortcut.keys} />
                </th>
                <td>{shortcut.does}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}
