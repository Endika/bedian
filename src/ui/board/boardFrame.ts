import type { ComponentChildren } from 'preact';
import type { View } from '../../application/board/editor/viewport';
import type { Frame } from '../../application/effects/plan/Plan';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { Portraits } from './usePortraits';

export type BoardFrame = Frame & { view: View };

export type BoardOverlay = (
  tokens: readonly BoardToken[],
  frame: BoardFrame,
  portraits: Portraits,
) => ComponentChildren;
