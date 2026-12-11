import { MAX_SIDE, MIN_SIDE } from '../../../domain/board/GridMap';

const WHOLE = /^\d{1,3}$/;

/** Whether typed text is a whole number of cells a map side can have. */
export const isSideText = (text: string): boolean =>
  WHOLE.test(text) && Number(text) >= MIN_SIDE && Number(text) <= MAX_SIDE;
