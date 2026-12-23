import type { ComponentChildren } from 'preact';
import type { View } from '../../application/board/editor/viewport';
import type { Frame } from '../../application/effects/effectPlan';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { Portraits } from './usePortraits';

/** What the board shows at this moment: the view of the person, and what it draws and covers. */
export type BoardFrame = Frame & { view: View };

/** What goes over the board, given the tokens it shows, how it looks now and the pictures of its tokens; the table puts its die and its effects there. */
export type BoardOverlay = (
  tokens: readonly BoardToken[],
  frame: BoardFrame,
  portraits: Portraits,
) => ComponentChildren;
